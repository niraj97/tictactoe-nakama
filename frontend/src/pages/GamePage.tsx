import React from 'react';
import Board from '../components/Board';
import GameStatusBar from '../components/GameStatus';
import { useGame } from '../hooks/useGame';

interface GamePageProps {
    matchId: string;
    onLeaveMatch: () => void;
}

const GamePage: React.FC<GamePageProps> = ({ matchId, onLeaveMatch }) => {
    const {
        gameState,
        myUserId,
        myMark,
        isMyTurn,
        connected,
        error,
        makeMove,
        leaveMatch,
        requestPlayAgain,
        rejectPlayAgain,
    } = useGame(matchId);

    const opponentId = gameState.players.find(p => p !== myUserId);
    const opponentName = opponentId ? gameState.playerNames[opponentId] : 'Opponent';
    const playAgainReqs = gameState.playAgainRequests || [];
    const iRequested = playAgainReqs.includes(myUserId);
    const opponentRequested = !!opponentId && playAgainReqs.includes(opponentId);
    
    // Show modal if the opponent requested it, and I haven't requested it yet
    const showRematchModal = gameState.status === 'finished' && opponentRequested && !iRequested;

    const handleReject = () => {
        rejectPlayAgain();
        handleLeave();
    };

    const handleLeave = () => {
        leaveMatch();
        onLeaveMatch();
    };

    if (!connected && !error) {
        return (
            <div style={{ textAlign: 'center', padding: '40px' }}>
                <div style={{ fontSize: '2rem', marginBottom: '12px' }}>⚡</div>
                <p style={{ color: 'var(--text-secondary)' }}>Connecting to match...</p>
            </div>
        );
    }

    if (error && !connected) {
        return (
            <div style={{ textAlign: 'center', padding: '40px' }}>
                <div style={{ fontSize: '2rem', marginBottom: '12px' }}>⚠️</div>
                <p style={{ color: 'var(--accent-x)', marginBottom: '16px' }}>Connection failed: {error}</p>
                <button className="btn-secondary" onClick={onLeaveMatch} style={{ width: 'auto', padding: '10px 24px' }}>
                    ← Back to Lobby
                </button>
            </div>
        );
    }

    return (
        <div
            className="slide-in"
            style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '20px',
                width: '100%',
                maxWidth: '480px',
                margin: '0 auto',
            }}
        >
            {/* Rematch Modal */}
            {showRematchModal && (
                <div style={{
                    position: 'fixed',
                    top: 0, left: 0, right: 0, bottom: 0,
                    background: 'rgba(0,0,0,0.6)',
                    backdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 1000
                }}>
                    <div className="glass-card slide-in" style={{ padding: '32px', textAlign: 'center', maxWidth: '340px' }}>
                        <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🔄</div>
                        <h3 style={{ marginBottom: '12px', fontSize: '1.2rem', fontWeight: 700 }}>Rematch Requested!</h3>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
                            Do you want to play again with <strong style={{ color: '#fff' }}>{opponentName}</strong>?
                        </p>
                        <div style={{ display: 'flex', gap: '12px' }}>
                            <button className="btn-secondary" style={{ flex: 1 }} onClick={handleReject}>No</button>
                            <button className="btn-primary" style={{ flex: 1 }} onClick={requestPlayAgain}>Yes!</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Error toast */}
            {error && (
                <div style={{
                    width: '100%',
                    padding: '10px 16px',
                    borderRadius: '10px',
                    background: 'rgba(255,107,107,0.1)',
                    border: '1px solid rgba(255,107,107,0.3)',
                    color: 'var(--accent-x)',
                    fontSize: '0.9rem',
                }}>
                    ⚠️ {error}
                </div>
            )}

            {/* Status bar */}
            <GameStatusBar
                status={gameState.status}
                currentTurn={gameState.currentTurn}
                myUserId={myUserId}
                myMark={myMark}
                winner={gameState.winner}
                winnerMark={gameState.winnerMark}
                players={gameState.players}
                marks={gameState.marks}
                playerNames={gameState.playerNames}
                matchId={matchId}
            />

            {/* Board */}
            <div className="glass-card" style={{ padding: '24px', width: '100%' }}>
                <Board
                    board={gameState.board}
                    winningCells={gameState.winningCells}
                    isMyTurn={isMyTurn}
                    myMark={myMark}
                    status={gameState.status}
                    onCellClick={makeMove}
                />
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
                {gameState.status === 'finished' ? (
                    <>
                        <button
                            id="btn-back-to-lobby"
                            className="btn-secondary"
                            onClick={handleLeave}
                            style={{ flex: 1 }}
                        >
                            ← Lobby
                        </button>
                        <button
                            id="btn-play-again"
                            className="btn-primary"
                            onClick={requestPlayAgain}
                            disabled={iRequested}
                            style={{ flex: 1, cursor: iRequested ? 'not-allowed' : 'pointer', opacity: iRequested ? 0.7 : 1 }}
                        >
                            {iRequested ? 'Waiting...' : '🔄 Play Again'}
                        </button>
                    </>
                ) : (
                    <button
                        id="btn-leave-match"
                        className="btn-danger"
                        onClick={handleLeave}
                    >
                        Leave Match
                    </button>
                )}
            </div>
        </div>
    );
};

export default GamePage;
