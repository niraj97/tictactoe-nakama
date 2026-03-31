import React, { useState, useEffect, useRef } from 'react';
import type { Socket } from '@heroiclabs/nakama-js';
import { callRpc, restoreSession, connectSocket } from '../lib/nakama';

interface LobbyProps {
    onJoinMatch: (matchId: string) => void;
}

const Lobby: React.FC<LobbyProps> = ({ onJoinMatch }) => {
    const [joinCode, setJoinCode] = useState('');
    const [loading, setLoading] = useState<'create' | 'join' | 'auto' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [createdCode, setCreatedCode] = useState<string | null>(null);
    const [createdMatchId, setCreatedMatchId] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [autoStatus, setAutoStatus] = useState<string>('');
    const socketRef = useRef<Socket | null>(null);
    const matchmakerTicketRef = useRef<string | null>(null);

    // Pre-connect socket for matchmaker
    useEffect(() => {
        restoreSession().then((sess) => {
            if (sess) return connectSocket();
            throw new Error("Not logged in");
        })
            .then((sock) => { socketRef.current = sock; })
            .catch(() => { });
        return () => {
            // Cancel matchmaker if component unmounts while waiting
            cancelMatchmaker();
        };
    }, []);

    const handleError = (e: unknown) => {
        setError(e instanceof Error ? e.message : 'Something went wrong. Is Nakama running?');
        setTimeout(() => setError(null), 5000);
    };

    const cancelMatchmaker = () => {
        const sock = socketRef.current;
        if (sock && matchmakerTicketRef.current) {
            sock.removeMatchmaker(matchmakerTicketRef.current).catch(() => { });
            matchmakerTicketRef.current = null;
        }
        setAutoStatus('');
        setLoading(null);
    };

    const handleCreate = async () => {
        setLoading('create');
        setError(null);
        setCreatedCode(null);
        setCreatedMatchId(null);
        try {
            const sess = await restoreSession();
            if (!sess) throw new Error("Please log in first");
            const result = await callRpc('create_match_with_code') as { matchId: string; code: string };
            setCreatedCode(result.code);
            setCreatedMatchId(result.matchId);
        } catch (e) {
            handleError(e);
        } finally {
            setLoading(null);
        }
    };

    const handleJoin = async () => {
        const code = joinCode.trim().toUpperCase();
        if (!code) return;
        setLoading('join');
        setError(null);
        try {
            const sess = await restoreSession();
            if (!sess) throw new Error("Please log in first");
            const result = await callRpc('join_by_code', { code }) as { matchId: string };
            onJoinMatch(result.matchId);
        } catch (e) {
            handleError(e instanceof Error ? new Error(`Invalid code: ${e.message}`) : e);
        } finally {
            setLoading(null);
        }
    };

    const handleAutoMatch = async () => {
        setLoading('auto');
        setError(null);
        setAutoStatus('Connecting...');
        try {
            const sess = await restoreSession();
            if (!sess) throw new Error("Please log in first");
            const sock = await connectSocket();
            socketRef.current = sock;

            setAutoStatus('Finding opponent...');

            // Listen for matchmaker matched event
            sock.onmatchmakermatched = (matched) => {
                matchmakerTicketRef.current = null;
                setLoading(null);
                setAutoStatus('');
                // Join the match that was created by the server-side matchmakerMatched handler
                const matchId = matched.match_id || '';
                onJoinMatch(matchId);
            };

            // Add to Nakama matchmaker pool (min 2, max 2 players)
            const ticket = await sock.addMatchmaker('*', 2, 2, {}, {});
            matchmakerTicketRef.current = ticket.ticket;
            setAutoStatus('Waiting for opponent... (click to cancel)');
        } catch (e) {
            handleError(e);
            setLoading(null);
            setAutoStatus('');
        }
    };

    const copyCode = () => {
        if (!createdCode) return;
        navigator.clipboard.writeText(createdCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="slide-in" style={{ width: '100%', maxWidth: '420px', margin: '0 auto' }}>
            {/* Logo */}
            <div style={{ textAlign: 'center', marginBottom: '40px' }}>
                <div style={{
                    fontSize: '4rem', fontWeight: 900, letterSpacing: '-0.04em',
                    background: 'linear-gradient(135deg, var(--accent-x), var(--accent-purple), var(--accent-o))',
                    WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                    marginBottom: '8px', lineHeight: 1,
                }}>
                    ✕ ◯ ✕
                </div>
                <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>Tic-Tac-Toe</h1>
                <p style={{ color: 'var(--text-secondary)', marginTop: '4px', fontSize: '0.9rem' }}>
                    Real-time multiplayer · Powered by Nakama
                </p>
            </div>

            {/* Error */}
            {error && (
                <div style={{
                    padding: '12px 16px', borderRadius: '12px',
                    background: 'rgba(255,107,107,0.1)', border: '1px solid rgba(255,107,107,0.3)',
                    color: 'var(--accent-x)', marginBottom: '16px', fontSize: '0.9rem',
                }}>
                    ⚠️ {error}
                </div>
            )}

            <div className="glass-card" style={{ padding: '28px' }}>

                {/* ── Quick Match ── */}
                <div style={{ marginBottom: '24px' }}>
                    {loading === 'auto' ? (
                        <div>
                            <div style={{
                                padding: '16px', borderRadius: '14px',
                                background: 'rgba(168,85,247,0.08)', border: '1px solid rgba(168,85,247,0.25)',
                                textAlign: 'center',
                            }}>
                                <div style={{ fontSize: '1.5rem', marginBottom: '8px', animation: 'winPulse 1.2s ease-in-out infinite' }}>⚡</div>
                                <div style={{ fontWeight: 600, color: '#c084fc', marginBottom: '4px' }}>{autoStatus}</div>
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                    Nakama matchmaker is finding you an opponent
                                </div>
                            </div>
                            <button
                                id="btn-cancel-match"
                                className="btn-secondary"
                                onClick={cancelMatchmaker}
                                style={{ marginTop: '8px' }}
                            >
                                Cancel
                            </button>
                        </div>
                    ) : (
                        <>
                            <button
                                id="btn-auto-match"
                                className="btn-primary"
                                onClick={handleAutoMatch}
                                disabled={loading !== null}
                                style={{ fontSize: '1.05rem', padding: '16px 28px' }}
                            >
                                ⚡ Quick Match
                            </button>
                            <p style={{ textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '8px' }}>
                                Auto-match via Nakama matchmaker
                            </p>
                        </>
                    )}
                </div>

                <div className="divider" />

                {/* ── Create Room ── */}
                <div style={{ marginBottom: '20px' }}>
                    <h3 style={{ fontWeight: 600, marginBottom: '12px', fontSize: '0.85rem', color: 'var(--text-secondary)', letterSpacing: '0.08em' }}>
                        CREATE PRIVATE ROOM
                    </h3>
                    <button
                        id="btn-create-match"
                        className="btn-secondary"
                        onClick={handleCreate}
                        disabled={loading !== null}
                    >
                        {loading === 'create' ? 'Creating...' : '+ Create Room'}
                    </button>

                    {createdCode && createdMatchId && (
                        <div style={{ marginTop: '14px' }}>
                            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                                Share this code with your opponent:
                            </p>
                            {/* 6-char code hero display */}
                            <div
                                id="match-code-display"
                                onClick={copyCode}
                                title="Click to copy"
                                style={{
                                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                                    padding: '18px', borderRadius: '16px', cursor: 'pointer',
                                    background: 'rgba(168,85,247,0.08)', border: '2px solid rgba(168,85,247,0.35)',
                                    transition: 'all 0.2s',
                                }}
                            >
                                {createdCode.split('').map((ch, i) => (
                                    <span key={i} style={{
                                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                        width: '42px', height: '52px', borderRadius: '10px',
                                        background: 'rgba(168,85,247,0.12)', border: '1px solid rgba(168,85,247,0.25)',
                                        fontSize: '1.6rem', fontWeight: 900, color: '#c084fc', fontFamily: 'monospace',
                                        letterSpacing: 0,
                                    }}>
                                        {ch}
                                    </span>
                                ))}
                                <span style={{ marginLeft: '8px', fontSize: '0.75rem', color: copied ? '#4ecdc4' : 'var(--text-secondary)' }}>
                                    {copied ? '✓' : '📋'}
                                </span>
                            </div>
                            <button
                                id="btn-enter-created-match"
                                className="btn-primary"
                                style={{ marginTop: '10px' }}
                                onClick={() => onJoinMatch(createdMatchId)}
                            >
                                Enter Room →
                            </button>
                        </div>
                    )}
                </div>

                <div className="divider" />

                {/* ── Join by Code ── */}
                <div>
                    <h3 style={{ fontWeight: 600, marginBottom: '12px', fontSize: '0.85rem', color: 'var(--text-secondary)', letterSpacing: '0.08em' }}>
                        JOIN WITH CODE
                    </h3>
                    <input
                        id="input-match-code"
                        className="input-field"
                        type="text"
                        placeholder="Enter 6-char code (e.g. A3B7K2)"
                        value={joinCode}
                        maxLength={6}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                        onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
                        style={{ marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.15em', fontFamily: 'monospace', fontSize: '1.1rem' }}
                    />
                    <button
                        id="btn-join-match"
                        className="btn-secondary"
                        onClick={handleJoin}
                        disabled={joinCode.trim().length !== 6 || loading !== null}
                    >
                        {loading === 'join' ? 'Joining...' : 'Join Room →'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default Lobby;
