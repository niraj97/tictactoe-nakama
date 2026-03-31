import React, { useEffect, useState } from 'react';
import type { GameStatus, Mark } from '../types/game';


interface GameStatusBarProps {
    status: GameStatus;
    currentTurn: string;
    myUserId: string;
    myMark: Mark;
    winner: string | null;
    winnerMark: Mark;
    players: string[];
    marks: Record<string, Mark>;
    playerNames: Record<string, string>;
    matchId: string;
}

const GameStatusBar: React.FC<GameStatusBarProps> = ({
    status,
    currentTurn,
    myUserId,
    myMark,
    winner,
    winnerMark,
    players,
    marks,
    playerNames,
    matchId,
}) => {
    const [timerSeconds, setTimerSeconds] = useState(30);

    useEffect(() => {
        if (status !== 'playing') return;
        setTimerSeconds(30);
        const interval = setInterval(() => {
            setTimerSeconds((s) => Math.max(0, s - 1));
        }, 1000);
        return () => clearInterval(interval);
    }, [status, currentTurn]);

    const isMyTurn = currentTurn === myUserId && status === 'playing';
    const opponentId = players.find((p) => p !== myUserId);
    const opponentMark = opponentId ? marks[opponentId] : null;

    const myName = playerNames[myUserId] ? `${playerNames[myUserId]} (You)` : 'You';
    const opponentName = opponentId ? playerNames[opponentId] : 'Opponent';

    const timerColor =
        timerSeconds > 15
            ? '#4ecdc4'
            : timerSeconds > 7
                ? '#f59e0b'
                : '#ef4444';

    return (
        <div className="glass-card p-4 slide-in" style={{ width: '100%', maxWidth: '380px', margin: '0 auto' }}>
            {/* Status Badge */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
                <span
                    className={`status-badge ${status === 'waiting'
                        ? 'badge-waiting'
                        : status === 'playing'
                            ? 'badge-playing'
                            : 'badge-finished'
                        }`}
                >
                    {status === 'waiting' && '⏳ Waiting for opponent'}
                    {status === 'playing' && (isMyTurn ? '🎯 Your turn' : "⏸ Opponent's turn")}
                    {status === 'finished' && '🏁 Game over'}
                </span>
            </div>

            {/* Player info */}
            {players.length > 0 && (
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', marginBottom: '12px' }}>
                    {/* Me */}
                    <div
                        style={{
                            flex: 1,
                            padding: '10px',
                            borderRadius: '12px',
                            textAlign: 'center',
                            background: myMark === 'X' ? 'rgba(255,107,107,0.08)' : 'rgba(78,205,196,0.08)',
                            border: `1px solid ${myMark === 'X' ? 'rgba(255,107,107,0.3)' : 'rgba(78,205,196,0.3)'}`,
                            opacity: isMyTurn ? 1 : 0.6,
                            transition: 'opacity 0.3s',
                        }}
                    >
                        <div style={{ fontSize: '1.5rem', fontWeight: 900, color: myMark === 'X' ? 'var(--accent-x)' : 'var(--accent-o)' }}>
                            {myMark === 'X' ? '✕' : myMark === 'O' ? '◯' : '?'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {myName} {isMyTurn && status === 'playing' && <span className="turn-pulse">●</span>}
                        </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', color: 'var(--text-secondary)', fontWeight: 600 }}>VS</div>

                    {/* Opponent */}
                    <div
                        style={{
                            flex: 1,
                            padding: '10px',
                            borderRadius: '12px',
                            textAlign: 'center',
                            background: opponentMark === 'X' ? 'rgba(255,107,107,0.08)' : opponentMark === 'O' ? 'rgba(78,205,196,0.08)' : 'rgba(255,255,255,0.03)',
                            border: `1px solid ${opponentMark === 'X' ? 'rgba(255,107,107,0.3)' : opponentMark === 'O' ? 'rgba(78,205,196,0.3)' : 'var(--border)'}`,
                            opacity: !isMyTurn && status === 'playing' ? 1 : 0.6,
                            transition: 'opacity 0.3s',
                        }}
                    >
                        <div style={{ fontSize: '1.5rem', fontWeight: 900, color: opponentMark === 'X' ? 'var(--accent-x)' : opponentMark === 'O' ? 'var(--accent-o)' : 'var(--text-secondary)' }}>
                            {opponentMark === 'X' ? '✕' : opponentMark === 'O' ? '◯' : '?'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {opponentName || 'Opponent'} {!isMyTurn && status === 'playing' && <span className="turn-pulse">●</span>}
                        </div>
                    </div>
                </div>
            )}

            {/* Timer */}
            {status === 'playing' && (
                <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                        <span>Move timer</span>
                        <span style={{ color: timerColor, fontWeight: 700 }}>{timerSeconds}s</span>
                    </div>
                    <div className="timer-bar">
                        <div
                            className="timer-fill"
                            style={{
                                width: `${(timerSeconds / 30) * 100}%`,
                                background: timerColor,
                            }}
                        />
                    </div>
                </div>
            )}

            {/* Game Over Message */}
            {status === 'finished' && (
                <div
                    style={{
                        marginTop: '12px',
                        padding: '16px',
                        borderRadius: '12px',
                        textAlign: 'center',
                        background: winner === 'draw'
                            ? 'rgba(99, 102, 241, 0.1)'
                            : winner === myUserId
                                ? 'rgba(78, 205, 196, 0.1)'
                                : 'rgba(255, 107, 107, 0.1)',
                        border: `1px solid ${winner === 'draw'
                            ? 'rgba(99, 102, 241, 0.3)'
                            : winner === myUserId
                                ? 'rgba(78, 205, 196, 0.3)'
                                : 'rgba(255, 107, 107, 0.3)'
                            }`,
                    }}
                >
                    <div style={{ fontSize: '2rem', marginBottom: '4px' }}>
                        {winner === 'draw' ? '🤝' : winner === myUserId ? '🏆' : '💀'}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>
                        {winner === 'draw' && "It's a draw!"}
                        {winner === myUserId && 'You win! 🎉'}
                        {winner && winner !== myUserId && winner !== 'draw' && 'You lose!'}
                    </div>
                    {winnerMark && winner !== 'draw' && (
                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '4px' }}>
                            {winnerMark === 'X' ? '✕' : '◯'}&nbsp;won this round
                        </div>
                    )}
                </div>
            )}

            {/* Match ID */}
            <div style={{ marginTop: '12px', fontSize: '0.75rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                Match ID:{' '}
                <span
                    title="Click to copy"
                    style={{ cursor: 'pointer', color: '#a78bfa', fontFamily: 'monospace' }}
                    onClick={() => navigator.clipboard.writeText(matchId)}
                >
                    {matchId.slice(0, 16)}...
                </span>
            </div>
        </div>
    );
};

export default GameStatusBar;
