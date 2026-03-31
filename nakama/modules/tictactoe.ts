// Tic-Tac-Toe Nakama Server Module
// Server-authoritative game logic with matchmaking

// ─── Types ───────────────────────────────────────────────────────────────────

type Mark = "X" | "O" | null;
type GameStatus = "waiting" | "playing" | "finished";

interface TicTacToeState {
    board: Mark[];           // 9 cells, index 0-8
    marks: Record<string, Mark>;  // userId -> mark
    players: string[];       // ordered player userIds
    currentTurn: string;     // userId whose turn it is
    status: GameStatus;
    winner: string | null;   // userId or "draw"
    winnerMark: Mark;
    winningCells: number[];
    moveCount: number;
    lastMoveTime: number;
    matchLabel: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const WINNING_COMBOS = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
    [0, 3, 6], [1, 4, 7], [2, 5, 8], // cols
    [0, 4, 8], [2, 4, 6],             // diagonals
];

const MOVE_TIMEOUT_MS = 30_000; // 30s per move
const TICK_RATE = 5;            // match loop ticks per second

// OpCodes for client <-> server messages
const OpCode = {
    STATE_UPDATE: 1,
    MAKE_MOVE: 2,
    PLAYER_READY: 3,
    GAME_OVER: 4,
    ERROR: 5,
    REMATCH_REQUEST: 6,
} as const;

// ─── Pure Game Logic ──────────────────────────────────────────────────────────

function checkWinner(board: Mark[]): { winner: Mark; cells: number[] } | null {
    for (const combo of WINNING_COMBOS) {
        const [a, b, c] = combo;
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return { winner: board[a], cells: combo };
        }
    }
    return null;
}

function isDraw(board: Mark[]): boolean {
    return board.every((cell) => cell !== null);
}

function createInitialState(matchLabel: string): TicTacToeState {
    return {
        board: Array(9).fill(null) as Mark[],
        marks: {},
        players: [],
        currentTurn: "",
        status: "waiting",
        winner: null,
        winnerMark: null,
        winningCells: [],
        moveCount: 0,
        lastMoveTime: Date.now(),
        matchLabel,
    };
}

// Serialize state for broadcasting (JSON)
function serializeState(state: TicTacToeState): string {
    return JSON.stringify({
        board: state.board,
        marks: state.marks,
        players: state.players,
        currentTurn: state.currentTurn,
        status: state.status,
        winner: state.winner,
        winnerMark: state.winnerMark,
        winningCells: state.winningCells,
        moveCount: state.moveCount,
    });
}

// ─── Match Handler ─────────────────────────────────────────────────────────────

const matchInit: nkruntime.MatchInitFunction<TicTacToeState> = (
    ctx,
    logger,
    nk,
    params
) => {
    const label = params["label"] || "tictactoe";
    logger.info("Match initialized: %s", label);
    return {
        state: createInitialState(label),
        tickRate: TICK_RATE,
        label: label,
    };
};

const matchJoinAttempt: nkruntime.MatchJoinAttemptFunction<TicTacToeState> = (
    ctx,
    logger,
    nk,
    dispatcher,
    tick,
    state,
    presence,
    metadata
) => {
    // Reject if match already has 2 players and game is playing
    if (state.players.length >= 2 && state.status !== "waiting") {
        return { state, accept: false, rejectMessage: "Match is full" };
    }
    // Allow spectators only if game already started — reject in this impl
    if (state.players.length >= 2) {
        return { state, accept: false, rejectMessage: "Match is full" };
    }
    logger.info("Player joining attempt: %s", presence.userId);
    return { state, accept: true };
};

const matchJoin: nkruntime.MatchJoinFunction<TicTacToeState> = (
    ctx,
    logger,
    nk,
    dispatcher,
    tick,
    state,
    presences
) => {
    for (const presence of presences) {
        if (state.players.includes(presence.userId)) continue;

        state.players.push(presence.userId);
        // Assign marks: first player = X, second = O
        const mark: Mark = state.players.length === 1 ? "X" : "O";
        state.marks[presence.userId] = mark;
        logger.info("Player %s joined as %s", presence.userId, mark);
    }

    // Both players joined — start game
    if (state.players.length === 2) {
        state.status = "playing";
        state.currentTurn = state.players[0]; // X goes first
        state.lastMoveTime = Date.now();
        dispatcher.broadcastMessage(
            OpCode.STATE_UPDATE,
            serializeState(state),
            null,
            null,
            true
        );
        logger.info("Game started!");
    } else {
        // Still waiting for second player
        dispatcher.broadcastMessage(
            OpCode.STATE_UPDATE,
            serializeState(state),
            null,
            null,
            true
        );
    }

    return { state };
};

const matchLeave: nkruntime.MatchLeaveFunction<TicTacToeState> = (
    ctx,
    logger,
    nk,
    dispatcher,
    tick,
    state,
    presences
) => {
    for (const presence of presences) {
        logger.info("Player %s left the match", presence.userId);

        // If game was in progress, the remaining player wins
        if (state.status === "playing") {
            state.status = "finished";
            const remainingPlayer = state.players.find(
                (id) => id !== presence.userId
            );
            if (remainingPlayer) {
                state.winner = remainingPlayer;
                state.winnerMark = state.marks[remainingPlayer];

                // Update leaderboard
                try {
                    const score = 1;
                    nk.leaderboardRecordWrite(
                        "tictactoe_leaderboard",
                        remainingPlayer,
                        "",
                        score,
                        0,
                        {}
                    );
                } catch (e) {
                    logger.error("Leaderboard write error: %v", e);
                }
            }

            const payload = JSON.stringify({
                ...JSON.parse(serializeState(state)),
                disconnected: presence.userId,
            });
            dispatcher.broadcastMessage(OpCode.GAME_OVER, payload, null, null, true);
        }
    }

    return { state };
};

const matchLoop: nkruntime.MatchLoopFunction<TicTacToeState> = (
    ctx,
    logger,
    nk,
    dispatcher,
    tick,
    state,
    messages
) => {
    // Check for timeout if game is in progress
    if (state.status === "playing") {
        const elapsed = Date.now() - state.lastMoveTime;
        if (elapsed > MOVE_TIMEOUT_MS) {
            // Current player timed out — other player wins
            const timedOutPlayer = state.currentTurn;
            const winnerPlayer = state.players.find((id) => id !== timedOutPlayer);
            state.status = "finished";
            if (winnerPlayer) {
                state.winner = winnerPlayer;
                state.winnerMark = state.marks[winnerPlayer];
            }
            const payload = JSON.stringify({
                ...JSON.parse(serializeState(state)),
                timeout: timedOutPlayer,
            });
            dispatcher.broadcastMessage(OpCode.GAME_OVER, payload, null, null, true);

            if (winnerPlayer) {
                try {
                    nk.leaderboardRecordWrite(
                        "tictactoe_leaderboard",
                        winnerPlayer,
                        "",
                        1,
                        0,
                        {}
                    );
                } catch (e) {
                    logger.error("Leaderboard write error: %v", e);
                }
            }
            return { state };
        }
    }

    // Process incoming messages
    for (const message of messages) {
        const opCode = message.opCode;
        const senderId = message.sender.userId;

        if (opCode === OpCode.MAKE_MOVE) {
            // Validate game state
            if (state.status !== "playing") {
                const errMsg = JSON.stringify({ error: "Game is not in progress" });
                dispatcher.broadcastMessage(OpCode.ERROR, errMsg, [message.sender], null, true);
                continue;
            }

            // Validate turn
            if (state.currentTurn !== senderId) {
                const errMsg = JSON.stringify({ error: "Not your turn" });
                dispatcher.broadcastMessage(OpCode.ERROR, errMsg, [message.sender], null, true);
                continue;
            }

            // Parse move
            let moveData: { position: number };
            try {
                const decoded = String.fromCharCode(
                    ...Array.from(new Uint8Array(message.data as ArrayBuffer))
                );
                moveData = JSON.parse(decoded);
            } catch (e) {
                const errMsg = JSON.stringify({ error: "Invalid message format" });
                dispatcher.broadcastMessage(OpCode.ERROR, errMsg, [message.sender], null, true);
                continue;
            }

            const position = moveData.position;

            // Validate position
            if (
                position === undefined ||
                position < 0 ||
                position > 8 ||
                !Number.isInteger(position)
            ) {
                const errMsg = JSON.stringify({
                    error: "Invalid position: must be 0-8",
                });
                dispatcher.broadcastMessage(OpCode.ERROR, errMsg, [message.sender], null, true);
                continue;
            }

            // Validate cell is empty
            if (state.board[position] !== null) {
                const errMsg = JSON.stringify({ error: "Cell already occupied" });
                dispatcher.broadcastMessage(OpCode.ERROR, errMsg, [message.sender], null, true);
                continue;
            }

            // Apply move
            const playerMark = state.marks[senderId];
            state.board[position] = playerMark;
            state.moveCount++;
            state.lastMoveTime = Date.now();

            // Check for winner
            const result = checkWinner(state.board);
            if (result) {
                state.status = "finished";
                state.winner = senderId;
                state.winnerMark = result.winner;
                state.winningCells = result.cells;

                dispatcher.broadcastMessage(
                    OpCode.GAME_OVER,
                    serializeState(state),
                    null,
                    null,
                    true
                );

                // Write leaderboard record
                try {
                    nk.leaderboardRecordWrite(
                        "tictactoe_leaderboard",
                        senderId,
                        "",
                        1,
                        0,
                        {}
                    );
                } catch (e) {
                    logger.error("Leaderboard write error: %v", e);
                }

                logger.info("Game over! Winner: %s (%s)", senderId, result.winner);
                return { state };
            }

            // Check for draw
            if (isDraw(state.board)) {
                state.status = "finished";
                state.winner = "draw";
                state.winnerMark = null;

                dispatcher.broadcastMessage(
                    OpCode.GAME_OVER,
                    serializeState(state),
                    null,
                    null,
                    true
                );
                logger.info("Game over! Draw.");
                return { state };
            }

            // Switch turn
            state.currentTurn = state.players.find((id) => id !== senderId) || "";

            // Broadcast updated state
            dispatcher.broadcastMessage(
                OpCode.STATE_UPDATE,
                serializeState(state),
                null,
                null,
                true
            );
        }
    }

    return { state };
};

const matchTerminate: nkruntime.MatchTerminateFunction<TicTacToeState> = (
    ctx,
    logger,
    nk,
    dispatcher,
    tick,
    state,
    graceSeconds
) => {
    logger.info("Match terminating, grace seconds: %d", graceSeconds);
    dispatcher.broadcastMessage(
        OpCode.ERROR,
        JSON.stringify({ error: "Match terminated" }),
        null,
        null,
        true
    );
    return { state };
};

const matchSignal: nkruntime.MatchSignalFunction<TicTacToeState> = (
    ctx,
    logger,
    nk,
    dispatcher,
    tick,
    state,
    data
) => {
    logger.info("Match signal received: %s", data);
    return { state, data: "" };
};

// ─── RPC: Create Match ─────────────────────────────────────────────────────────

const rpcCreateMatch: nkruntime.RpcFunction = (
    ctx,
    logger,
    nk,
    payload
): string => {
    const matchId = nk.matchCreate("tictactoe", { label: "tictactoe" });
    logger.info("Created match: %s", matchId);
    return JSON.stringify({ matchId });
};

// ─── RPC: Find Match (Auto-Matchmaking) ────────────────────────────────────────

const rpcFindMatch: nkruntime.RpcFunction = (
    ctx,
    logger,
    nk,
    payload
): string => {
    // Add to matchmaker pool
    const ticket = nk.matchmakerAdd(
        ctx,
        1,   // min players (besides self)
        1,   // max players (besides self)
        "", // query
        {}   // string properties
    );
    logger.info("Added to matchmaker pool, ticket: %s", ticket);
    return JSON.stringify({ ticket });
};

// ─── RPC: Get Leaderboard ─────────────────────────────────────────────────────

const rpcGetLeaderboard: nkruntime.RpcFunction = (
    ctx,
    logger,
    nk,
    payload
): string => {
    try {
        const records = nk.leaderboardRecordsList(
            "tictactoe_leaderboard",
            [],
            10,
            undefined,
            undefined
        );
        return JSON.stringify({
            records: records.records?.map((r) => ({
                ownerId: r.ownerId,
                username: r.username,
                score: r.score,
                rank: r.rank,
            })) || [],
        });
    } catch (e) {
        logger.error("Leaderboard error: %v", e);
        return JSON.stringify({ records: [] });
    }
};

// ─── Registration ─────────────────────────────────────────────────────────────

function InitModule(
    ctx: nkruntime.Context,
    logger: nkruntime.Logger,
    nk: nkruntime.Nakama,
    initializer: nkruntime.Initializer
): Error | null {
    // Create leaderboard if doesn't exist
    try {
        nk.leaderboardCreate(
            "tictactoe_leaderboard",
            false, // not authoritative
            "desc",
            "best",
            "",
            {}
        );
    } catch (e) {
        // Leaderboard may already exist
        logger.info("Leaderboard already exists or created");
    }

    // Register match handler
    initializer.registerMatch("tictactoe", {
        matchInit,
        matchJoinAttempt,
        matchJoin,
        matchLeave,
        matchLoop,
        matchTerminate,
        matchSignal,
    });

    // Register RPC endpoints
    initializer.registerRpc("create_match", rpcCreateMatch);
    initializer.registerRpc("find_match", rpcFindMatch);
    initializer.registerRpc("get_leaderboard", rpcGetLeaderboard);

    logger.info("TicTacToe module initialized successfully");
    return null;
}
