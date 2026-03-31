export type Mark = 'X' | 'O' | null;
export type GameStatus = 'waiting' | 'playing' | 'finished';

export interface GameState {
    board: Mark[];
    marks: Record<string, Mark>;
    playerNames: Record<string, string>;
    players: string[];
    currentTurn: string;
    status: GameStatus;
    winner: string | null;   // userId or 'draw'
    winnerMark: Mark;
    winningCells: number[];
    moveCount: number;
    playAgainRequests: string[];
}

export interface LeaderboardEntry {
    ownerId: string;
    username: string;
    score: number;
    rank: number;
    metadata?: {
        wins: number;
        losses: number;
        draws: number;
    };
}

export const OpCode = {
    STATE_UPDATE: 1,
    MAKE_MOVE: 2,
    GAME_OVER: 4,
    ERROR: 5,
    PLAY_AGAIN_REQUEST: 6,
    PLAY_AGAIN_REJECT: 7,
} as const;

export const INITIAL_BOARD: Mark[] = Array(9).fill(null);
