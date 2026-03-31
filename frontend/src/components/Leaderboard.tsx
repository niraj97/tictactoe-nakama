import React from 'react';
import { useLeaderboard } from '../hooks/useLeaderboard';
import { getSession } from '../lib/nakama';

const Leaderboard: React.FC = () => {
    const { entries, loading, refresh } = useLeaderboard();
    const myUsername = getSession()?.username;

    return (
        <div className="glass-card slide-in" style={{ padding: '24px', width: '100%', maxWidth: '480px', margin: '0 auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h2 style={{ fontWeight: 700, fontSize: '1.1rem' }}>🏆 Leaderboard</h2>
                <button
                    onClick={refresh}
                    style={{
                        background: 'transparent',
                        border: '1px solid var(--border)',
                        borderRadius: '8px',
                        color: 'var(--text-secondary)',
                        padding: '4px 10px',
                        cursor: 'pointer',
                        fontSize: '0.8rem',
                        transition: 'all 0.2s',
                    }}
                >
                    ↻ Refresh
                </button>
            </div>

            {loading ? (
                <div style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '20px' }}>
                    Loading...
                </div>
            ) : entries.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '20px', fontSize: '0.9rem' }}>
                    No games played yet. Be the first winner!
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {entries.map((entry, i) => (
                        <div
                            key={entry.ownerId}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '12px',
                                padding: '10px 14px',
                                borderRadius: '12px',
                                background: i === 0
                                    ? 'rgba(251, 191, 36, 0.08)'
                                    : i === 1
                                        ? 'rgba(148, 163, 184, 0.06)'
                                        : i === 2
                                            ? 'rgba(180, 83, 9, 0.06)'
                                            : 'rgba(255,255,255,0.02)',
                                border: `1px solid ${i === 0 ? 'rgba(251,191,36,0.2)' : i === 1 ? 'rgba(148,163,184,0.15)' : i === 2 ? 'rgba(180,83,9,0.15)' : 'var(--border)'
                                    }`,
                            }}
                        >
                            <div style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '50%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 700,
                                fontSize: '0.85rem',
                                background: i === 0 ? '#fbbf24' : i === 1 ? '#94a3b8' : i === 2 ? '#b45309' : 'var(--bg-card)',
                                color: i < 3 ? '#000' : 'var(--text-secondary)',
                                flexShrink: 0,
                            }}>
                                {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${entry.rank || i + 1}`}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{
                                    fontWeight: 600,
                                    fontSize: '0.9rem',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                }}>
                                    {entry.username || entry.ownerId.slice(0, 12) + '...'} {entry.username === myUsername && <span style={{ color: 'var(--accent-x)', fontSize: '0.75rem', opacity: 0.8 }}>(You)</span>}
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '8px', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'center' }}>
                                <div style={{ width: '24px' }}>
                                    <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.4)' }}>W</div>
                                    <div style={{ color: '#4ecdc4' }}>{entry.metadata?.wins || 0}</div>
                                </div>
                                <div style={{ width: '24px' }}>
                                    <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.4)' }}>D</div>
                                    <div>{entry.metadata?.draws || 0}</div>
                                </div>
                                <div style={{ width: '24px' }}>
                                    <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.4)' }}>L</div>
                                    <div style={{ color: '#ff6b6b' }}>{entry.metadata?.losses || 0}</div>
                                </div>
                            </div>

                            <div style={{
                                fontWeight: 800,
                                fontSize: '1rem',
                                color: i === 0 ? '#fbbf24' : 'var(--accent-x)',
                                width: '40px',
                                textAlign: 'right'
                            }}>
                                {entry.score}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default Leaderboard;
