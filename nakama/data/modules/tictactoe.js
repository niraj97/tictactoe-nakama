// Tic-Tac-Toe Nakama Server Module (JavaScript)
// Server-authoritative game logic
// This file is loaded directly by Nakama's Goja JavaScript runtime

var WINNING_COMBOS = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
];

var MOVE_TIMEOUT_MS = 30000;
var TICK_RATE = 5;

var OpCode = {
    STATE_UPDATE: 1,
    MAKE_MOVE: 2,
    GAME_OVER: 4,
    ERROR: 5,
    PLAY_AGAIN_REQUEST: 6,
    PLAY_AGAIN_REJECT: 7
};

// ─── Pure Game Logic ────────────────────────────────────────────────────────

function checkWinner(board) {
    for (var i = 0; i < WINNING_COMBOS.length; i++) {
        var combo = WINNING_COMBOS[i];
        var a = combo[0], b = combo[1], c = combo[2];
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return { winner: board[a], cells: combo };
        }
    }
    return null;
}

function isDraw(board) {
    for (var i = 0; i < board.length; i++) {
        if (board[i] === null) return false;
    }
    return true;
}

function createInitialState(label) {
    return {
        board: [null, null, null, null, null, null, null, null, null],
        marks: {},
        playerNames: {},
        players: [],
        currentTurn: '',
        status: 'waiting',
        winner: null,
        winnerMark: null,
        winningCells: [],
        moveCount: 0,
        lastMoveTime: Date.now(),
        matchLabel: label || 'tictactoe',
        playAgainRequests: []
    };
}

function serializeState(state) {
    return JSON.stringify({
        board: state.board,
        marks: state.marks,
        playerNames: state.playerNames,
        players: state.players,
        currentTurn: state.currentTurn,
        status: state.status,
        winner: state.winner,
        winnerMark: state.winnerMark,
        winningCells: state.winningCells,
        moveCount: state.moveCount,
        playAgainRequests: state.playAgainRequests || []
    });
}

function updatePlayerStats(nk, logger, userId, username, resultType) {
    if (!userId || !username) return;
    try {
        var reads = [{ collection: 'tictactoe_stats', key: 'stats', userId: userId }];
        var results = nk.storageRead(reads);
        
        var stats = { wins: 0, losses: 0, draws: 0 };
        if (results && results.length > 0) {
            stats = results[0].value;
            stats.wins = stats.wins || 0;
            stats.losses = stats.losses || 0;
            stats.draws = stats.draws || 0;
        }

        if (resultType === 'win') stats.wins++;
        else if (resultType === 'loss') stats.losses++;
        else if (resultType === 'draw') stats.draws++;

        var write = {
            collection: 'tictactoe_stats', key: 'stats',
            permissionRead: 1, permissionWrite: 0,
            value: stats, userId: userId
        };
        nk.storageWrite([write]);

        var score = (stats.wins * 3) + (stats.draws * 1);
        nk.leaderboardRecordWrite('tictactoe_global', userId, username, score, 0, stats);
        logger.info('Updated stats %s: W:%d L:%d D:%d Pts:%d', username, stats.wins, stats.losses, stats.draws, score);
    } catch (e) {
        logger.error('Stats update error for %s: %v', userId, e);
    }
}

// ─── Match Handler ──────────────────────────────────────────────────────────

function matchInit(ctx, logger, nk, params) {
    var label = (params && params['label']) ? params['label'] : 'tictactoe';
    logger.info('Match init: %s', label);
    return {
        state: createInitialState(label),
        tickRate: TICK_RATE,
        label: label
    };
}

function matchJoinAttempt(ctx, logger, nk, dispatcher, tick, state, presence, metadata) {
    if (state.players.length >= 2) {
        return { state: state, accept: false, rejectMessage: 'Match is full' };
    }
    return { state: state, accept: true };
}

function matchJoin(ctx, logger, nk, dispatcher, tick, state, presences) {
    for (var i = 0; i < presences.length; i++) {
        var presence = presences[i];
        if (state.players.indexOf(presence.userId) !== -1) continue;

        state.players.push(presence.userId);
        var mark = state.players.length === 1 ? 'X' : 'O';
        state.marks[presence.userId] = mark;
        state.playerNames[presence.userId] = presence.username;
        logger.info('Player %s (%s) joined as %s', presence.userId, presence.username, mark);
    }

    if (state.players.length === 2) {
        state.status = 'playing';
        state.currentTurn = state.players[0];
        state.lastMoveTime = Date.now();
        logger.info('Game started!');
    }

    dispatcher.broadcastMessage(OpCode.STATE_UPDATE, serializeState(state), null, null, true);
    return { state: state };
}

function matchLeave(ctx, logger, nk, dispatcher, tick, state, presences) {
    for (var i = 0; i < presences.length; i++) {
        var presence = presences[i];
        logger.info('Player %s left', presence.userId);

        if (state.status === 'playing') {
            state.status = 'finished';
            var remaining = null;
            for (var j = 0; j < state.players.length; j++) {
                if (state.players[j] !== presence.userId) {
                    remaining = state.players[j];
                    break;
                }
            }
            if (remaining) {
                state.winner = remaining;
                state.winnerMark = state.marks[remaining];
                updatePlayerStats(nk, logger, remaining, state.playerNames[remaining], 'win');
                updatePlayerStats(nk, logger, presence.userId, state.playerNames[presence.userId], 'loss');
            }
            var payload = serializeState(state);
            dispatcher.broadcastMessage(OpCode.GAME_OVER, payload, null, null, true);
        }
    }
    return { state: state };
}

function matchLoop(ctx, logger, nk, dispatcher, tick, state, messages) {
    // Check move timeout
    if (state.status === 'playing') {
        var elapsed = Date.now() - state.lastMoveTime;
        if (elapsed > MOVE_TIMEOUT_MS) {
            var timedOut = state.currentTurn;
            var winner = null;
            for (var i = 0; i < state.players.length; i++) {
                if (state.players[i] !== timedOut) {
                    winner = state.players[i];
                    break;
                }
            }
            state.status = 'finished';
            if (winner) {
                state.winner = winner;
                state.winnerMark = state.marks[winner];
                updatePlayerStats(nk, logger, winner, state.playerNames[winner], 'win');
                updatePlayerStats(nk, logger, timedOut, state.playerNames[timedOut], 'loss');
            }
            var timeoutPayload = JSON.stringify(JSON.parse(serializeState(state)));
            dispatcher.broadcastMessage(OpCode.GAME_OVER, timeoutPayload, null, null, true);
            return { state: state };
        }
    }

    // Process messages
    for (var mi = 0; mi < messages.length; mi++) {
        var message = messages[mi];
        var opCode = message.opCode;
        var senderId = message.sender.userId;

        if (opCode === OpCode.MAKE_MOVE) {
            // Validate game status
            if (state.status !== 'playing') {
                dispatcher.broadcastMessage(
                    OpCode.ERROR,
                    JSON.stringify({ error: 'Game is not in progress' }),
                    [message.sender], null, true
                );
                continue;
            }

            // Validate turn
            if (state.currentTurn !== senderId) {
                dispatcher.broadcastMessage(
                    OpCode.ERROR,
                    JSON.stringify({ error: 'Not your turn' }),
                    [message.sender], null, true
                );
                continue;
            }

            // Parse move
            var moveData;
            try {
                var decoded = String.fromCharCode.apply(null, new Uint8Array(message.data));
                moveData = JSON.parse(decoded);
            } catch (e) {
                dispatcher.broadcastMessage(
                    OpCode.ERROR,
                    JSON.stringify({ error: 'Invalid message format' }),
                    [message.sender], null, true
                );
                continue;
            }

            var position = moveData.position;

            // Validate position
            if (position === undefined || position < 0 || position > 8 || Math.floor(position) !== position) {
                dispatcher.broadcastMessage(
                    OpCode.ERROR,
                    JSON.stringify({ error: 'Invalid position: must be 0-8' }),
                    [message.sender], null, true
                );
                continue;
            }

            // Validate cell is empty
            if (state.board[position] !== null) {
                dispatcher.broadcastMessage(
                    OpCode.ERROR,
                    JSON.stringify({ error: 'Cell already occupied' }),
                    [message.sender], null, true
                );
                continue;
            }

            // Apply move
            state.board[position] = state.marks[senderId];
            state.moveCount++;
            state.lastMoveTime = Date.now();

            // Check winner
            var result = checkWinner(state.board);
            if (result) {
                state.status = 'finished';
                state.winner = senderId;
                state.winnerMark = result.winner;
                state.winningCells = result.cells;
                dispatcher.broadcastMessage(OpCode.GAME_OVER, serializeState(state), null, null, true);
                updatePlayerStats(nk, logger, senderId, state.playerNames[senderId], 'win');
                for (var li = 0; li < state.players.length; li++) {
                    if (state.players[li] !== senderId) {
                        updatePlayerStats(nk, logger, state.players[li], state.playerNames[state.players[li]], 'loss');
                    }
                }
                logger.info('Game over! Winner: %s', senderId);
                return { state: state };
            }

            // Check draw
            if (isDraw(state.board)) {
                state.status = 'finished';
                state.winner = 'draw';
                state.winnerMark = null;
                dispatcher.broadcastMessage(OpCode.GAME_OVER, serializeState(state), null, null, true);
                for (var ci = 0; ci < state.players.length; ci++) {
                    updatePlayerStats(nk, logger, state.players[ci], state.playerNames[state.players[ci]], 'draw');
                }
                logger.info('Game over! Draw.');
                return { state: state };
            }

            // Switch turn
            for (var pi = 0; pi < state.players.length; pi++) {
                if (state.players[pi] !== senderId) {
                    state.currentTurn = state.players[pi];
                    break;
                }
            }

            // Broadcast state
            dispatcher.broadcastMessage(OpCode.STATE_UPDATE, serializeState(state), null, null, true);
        } else if (opCode === OpCode.PLAY_AGAIN_REQUEST) {
            if (state.status !== 'finished') continue;
            if (state.playAgainRequests.indexOf(senderId) === -1) {
                state.playAgainRequests.push(senderId);
            }

            if (state.playAgainRequests.length === 2 && state.players.length === 2) {
                // Both want to play again! Reset the match
                state.board = [null, null, null, null, null, null, null, null, null];
                state.status = 'playing';
                state.winner = null;
                state.winnerMark = null;
                state.winningCells = [];
                state.moveCount = 0;
                state.lastMoveTime = Date.now();
                state.playAgainRequests = [];
                
                // Swap markers so it's fair
                var p1 = state.players[0];
                var p2 = state.players[1];
                var p1Mark = state.marks[p1];
                state.marks[p1] = state.marks[p2];
                state.marks[p2] = p1Mark;
                
                // The player who is now 'X' goes first
                state.currentTurn = state.marks[p1] === 'X' ? p1 : p2;
                
                logger.info('Match restarted by vote!');
                dispatcher.broadcastMessage(OpCode.STATE_UPDATE, serializeState(state), null, null, true);
            } else {
                // Just broadcast the new state so the UI knows one player voted
                dispatcher.broadcastMessage(OpCode.STATE_UPDATE, serializeState(state), null, null, true);
            }
        } else if (opCode === OpCode.PLAY_AGAIN_REJECT) {
            // Terminate match nicely
            dispatcher.broadcastMessage(
                OpCode.ERROR,
                JSON.stringify({ error: 'Opponent declined to play again.' }),
                null, null, true
            );
            return null;
        }
    }

    return { state: state };
}

function matchTerminate(ctx, logger, nk, dispatcher, tick, state, graceSeconds) {
    logger.info('Match terminating');
    dispatcher.broadcastMessage(
        OpCode.ERROR,
        JSON.stringify({ error: 'Match terminated' }),
        null, null, true
    );
    return { state: state };
}

function matchSignal(ctx, logger, nk, dispatcher, tick, state, data) {
    return { state: state, data: '' };
}

// ─── RPC Functions ───────────────────────────────────────────────────────────

var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No ambiguous chars (0/O, 1/I)
var SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000000';

function generateCode() {
    var code = '';
    for (var i = 0; i < 6; i++) {
        code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return code;
}

// Create a match and return a short 6-char room code
function rpcCreateMatchWithCode(ctx, logger, nk, payload) {
    var matchId = nk.matchCreate('tictactoe', { label: 'tictactoe' });

    // Generate unique code (retry up to 5 times on collision)
    var code;
    for (var attempt = 0; attempt < 5; attempt++) {
        code = generateCode();
        try {
            // Check if code already exists
            var existing = nk.storageRead([{ collection: 'match_codes', key: code, userId: SYSTEM_USER_ID }]);
            if (!existing || existing.length === 0) break;
        } catch (e) {
            break; // storage read failed, use this code
        }
    }

    // Store code -> matchId mapping (expires after 1 hour via TTL in value)
    nk.storageWrite([{
        collection: 'match_codes',
        key: code,
        userId: SYSTEM_USER_ID,
        value: { matchId: matchId, createdAt: Date.now() },
        permissionRead: 2,  // public read
        permissionWrite: 0  // no user write
    }]);

    logger.info('Created match %s with code %s', matchId, code);
    return JSON.stringify({ matchId: matchId, code: code });
}

// Look up full matchId by 6-char code
function rpcJoinByCode(ctx, logger, nk, payload) {
    var data;
    try {
        if (typeof payload === 'undefined' || !payload) {
            throw new Error('Payload is empty');
        }
        if (typeof payload === 'string') {
            data = JSON.parse(payload);
        } else {
            data = payload;
        }
    } catch (e) {
        throw new Error('Invalid payload parse error. Payload was: ' + JSON.stringify(payload) + '. Error: ' + e.message);
    }

    var code = (data.code || '').toUpperCase().trim();
    if (code.length !== 6) {
        throw new Error('Code must be exactly 6 characters');
    }

    var result = nk.storageRead([{ collection: 'match_codes', key: code, userId: SYSTEM_USER_ID }]);
    if (!result || result.length === 0) {
        throw new Error('Room code not found or expired');
    }

    var matchId = result[0].value.matchId;
    logger.info('Code %s resolved to match %s', code, matchId);
    return JSON.stringify({ matchId: matchId });
}

function rpcGetLeaderboard(ctx, logger, nk, payload) {
    try {
        var records = nk.leaderboardRecordsList('tictactoe_global', [], 10, null, 0);
        var result = [];
        if (records && records.records) {
            for (var i = 0; i < records.records.length; i++) {
                var r = records.records[i];
                result.push({
                    ownerId: r.ownerId,
                    username: r.username,
                    score: r.score,
                    rank: r.rank,
                    metadata: r.metadata
                });
            }
        }
        return JSON.stringify({ records: result });
    } catch (e) {
        logger.error('Leaderboard error: %v', e);
        return JSON.stringify({ records: [] });
    }
}

// Matchmaker matched handler — auto-create match when 2 players are paired
function matchmakerMatched(ctx, logger, nk, matches) {
    var matchId = nk.matchCreate('tictactoe', { label: 'tictactoe' });
    logger.info('Matchmaker created match: %s for %d players', matchId, matches.length);
    return matchId;
}

// ─── Module Initializer ──────────────────────────────────────────────────────

function InitModule(ctx, logger, nk, initializer) {
    try {
        nk.leaderboardCreate('tictactoe_global', false, 'desc', 'set', '', {});
    } catch (e) {
        logger.info('Leaderboard already exists');
    }

    initializer.registerMatch('tictactoe', {
        matchInit: matchInit,
        matchJoinAttempt: matchJoinAttempt,
        matchJoin: matchJoin,
        matchLeave: matchLeave,
        matchLoop: matchLoop,
        matchTerminate: matchTerminate,
        matchSignal: matchSignal
    });

    // Register matchmaker handler for auto-matching
    initializer.registerMatchmakerMatched(matchmakerMatched);

    initializer.registerRpc('create_match_with_code', rpcCreateMatchWithCode);
    initializer.registerRpc('join_by_code', rpcJoinByCode);
    initializer.registerRpc('get_leaderboard', rpcGetLeaderboard);

    logger.info('TicTacToe module initialized!');
}
