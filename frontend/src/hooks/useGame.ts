import { useState, useEffect, useCallback, useRef } from 'react';
import type { MatchData, Socket } from '@heroiclabs/nakama-js';
import { restoreSession, connectSocket, getSocket } from '../lib/nakama';
import type { GameState, Mark } from '../types/game';
import { OpCode, INITIAL_BOARD } from '../types/game';

interface UseGameReturn {
    gameState: GameState;
    myUserId: string;
    myMark: Mark;
    matchId: string;
    isMyTurn: boolean;
    connected: boolean;
    error: string | null;
    makeMove: (position: number) => void;
    leaveMatch: () => void;
    requestPlayAgain: () => void;
    rejectPlayAgain: () => void;
}

const createDefaultState = (): GameState => ({
    board: [...INITIAL_BOARD],
    marks: {},
    playerNames: {},
    players: [],
    currentTurn: '',
    status: 'waiting',
    winner: null,
    winnerMark: null,
    winningCells: [],
    moveCount: 0,
    playAgainRequests: [],
});

export function useGame(matchId: string): UseGameReturn {
    const [gameState, setGameState] = useState<GameState>(createDefaultState());
    const [myUserId, setMyUserId] = useState<string>('');
    const [connected, setConnected] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const socketRef = useRef<Socket | null>(null);

    const myMark: Mark = myUserId && gameState.marks ? (gameState.marks[myUserId] ?? null) : null;
    const isMyTurn = gameState.status === 'playing' && gameState.currentTurn === myUserId;

    const handleMatchData = useCallback((data: MatchData) => {
        const opCode = data.op_code;

        try {
            let decoded: string;
            if (data.data instanceof ArrayBuffer) {
                decoded = new TextDecoder().decode(data.data);
            } else if (data.data instanceof Uint8Array) {
                decoded = new TextDecoder().decode(data.data);
            } else {
                decoded = String(data.data);
            }

            const payload = JSON.parse(decoded) as GameState | { error: string };

            if (opCode === OpCode.STATE_UPDATE || opCode === OpCode.GAME_OVER) {
                setGameState((prev) => ({ ...prev, ...(payload as GameState) }));
            } else if (opCode === OpCode.ERROR) {
                const errPayload = payload as { error: string };
                setError(errPayload.error || 'Server error');
                setTimeout(() => setError(null), 3000);
            }
        } catch {
            // ignore parse errors
        }
    }, []);

    useEffect(() => {
        let mounted = true;
        let localMatchId = matchId;

        const setup = async () => {
            try {
                const session = await restoreSession();
                if (!session) throw new Error("Not authenticated");
                if (!mounted) return;
                setMyUserId(session.user_id || '');

                const sock = await connectSocket();
                if (!mounted) return;
                socketRef.current = sock;

                sock.onmatchdata = handleMatchData;
                sock.ondisconnect = () => {
                    if (mounted) setConnected(false);
                };

                await sock.joinMatch(localMatchId);
                if (mounted) setConnected(true);
            } catch (e: unknown) {
                if (mounted) {
                    setError(e instanceof Error ? e.message : 'Connection failed');
                }
            }
        };

        setup();

        return () => {
            mounted = false;
            const sock = getSocket();
            if (sock && localMatchId) {
                sock.leaveMatch(localMatchId).catch(() => { });
            }
        };
    }, [matchId, handleMatchData]);

    const makeMove = useCallback((position: number) => {
        const sock = socketRef.current || getSocket();
        if (!sock || !connected) return;
        if (!isMyTurn) return;
        if (gameState.board[position] !== null) return;

        const payload = JSON.stringify({ position });
        const encoded = new TextEncoder().encode(payload);
        sock.sendMatchState(matchId, OpCode.MAKE_MOVE, encoded).catch((e: unknown) => {
            setError(e instanceof Error ? e.message : 'Send failed');
        });
    }, [matchId, connected, isMyTurn, gameState.board]);

    const leaveMatch = useCallback(() => {
        const sock = socketRef.current || getSocket();
        if (sock) {
            sock.leaveMatch(matchId).catch(() => { });
        }
    }, [matchId]);

    const requestPlayAgain = useCallback(() => {
        const sock = socketRef.current || getSocket();
        if (!sock || !connected) return;
        sock.sendMatchState(matchId, OpCode.PLAY_AGAIN_REQUEST, new Uint8Array()).catch(() => {});
    }, [matchId, connected]);

    const rejectPlayAgain = useCallback(() => {
        const sock = socketRef.current || getSocket();
        if (!sock || !connected) return;
        sock.sendMatchState(matchId, OpCode.PLAY_AGAIN_REJECT, new Uint8Array()).catch(() => {});
    }, [matchId, connected]);

    return { gameState, myUserId, myMark, matchId, isMyTurn, connected, error, makeMove, leaveMatch, requestPlayAgain, rejectPlayAgain };
}
