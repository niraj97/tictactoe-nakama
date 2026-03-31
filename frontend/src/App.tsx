import { useState, useEffect } from 'react';
import './index.css';
import Lobby from './components/Lobby';
import Leaderboard from './components/Leaderboard';
import GamePage from './pages/GamePage';
import Login from './components/Login';
import { restoreSession, logoutUser, getSession } from './lib/nakama';

type View = 'login' | 'lobby' | 'game' | 'leaderboard';

function App() {
  const [view, setView] = useState<View>('login');
  const [matchId, setMatchId] = useState<string>('');
  const [isInitializing, setIsInitializing] = useState(true);
  const [myUsername, setMyUsername] = useState<string | null>(null);

  // Check authentication on app load
  useEffect(() => {
    restoreSession().then(sess => {
      if (sess) {
        setMyUsername(sess.username || null);
        setView('lobby');
      } else {
        setView('login');
      }
    }).finally(() => {
      setIsInitializing(false);
    });
  }, []);

  const handleJoinMatch = (id: string) => {
    setMatchId(id);
    setView('game');
  };

  const handleLeaveMatch = () => {
    setMatchId('');
    setView('lobby');
  };

  const handleLogout = () => {
    logoutUser();
    setView('login');
    setMatchId('');
    setMyUsername(null);
  };

  if (isInitializing) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'var(--text-secondary)' }}>Loading...</p>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <header style={{
        padding: '16px 24px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottom: '1px solid var(--border)',
        background: 'rgba(10,10,15,0.8)',
        backdropFilter: 'blur(20px)',
        position: 'sticky',
        top: 0,
        zIndex: 100,
      }}>
        <div
          style={{ cursor: view !== 'login' ? 'pointer' : 'default', display: 'flex', alignItems: 'center', gap: '10px' }}
          onClick={() => {
            if (view !== 'game' && view !== 'login') setView('lobby');
          }}
        >
          <span style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--accent-x)' }}>✕</span>
          <span style={{ fontSize: '1.2rem', fontWeight: 900 }}>Tic-Tac-Toe</span>
          <span style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--accent-o)' }}>◯</span>
        </div>

        <nav style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {view !== 'login' && view !== 'game' && (
            <>
              {myUsername && <span style={{ marginRight: '16px', fontWeight: 600, color: 'var(--text-secondary)' }}>Welcome, <span style={{ color: 'var(--text-primary)' }}>{myUsername}</span></span>}
              <button
                id="nav-lobby"
                onClick={() => setView('lobby')}
                style={{
                  background: view === 'lobby' ? 'rgba(168,85,247,0.15)' : 'transparent',
                  border: `1px solid ${view === 'lobby' ? 'rgba(168,85,247,0.4)' : 'var(--border)'}`,
                  borderRadius: '10px',
                  padding: '6px 14px',
                  color: view === 'lobby' ? '#c084fc' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  transition: 'all 0.2s',
                }}
              >
                Play
              </button>
              <button
                id="nav-leaderboard"
                onClick={() => setView('leaderboard')}
                style={{
                  background: view === 'leaderboard' ? 'rgba(168,85,247,0.15)' : 'transparent',
                  border: `1px solid ${view === 'leaderboard' ? 'rgba(168,85,247,0.4)' : 'var(--border)'}`,
                  borderRadius: '10px',
                  padding: '6px 14px',
                  color: view === 'leaderboard' ? '#c084fc' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  transition: 'all 0.2s',
                }}
              >
                🏆 Leaderboard
              </button>
              <button
                id="nav-logout"
                onClick={handleLogout}
                style={{
                  background: 'transparent',
                  border: '1px solid rgba(255,107,107,0.3)',
                  borderRadius: '10px',
                  padding: '6px 14px',
                  color: 'rgba(255,107,107,0.8)',
                  cursor: 'pointer',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  transition: 'all 0.2s',
                  marginLeft: '8px',
                }}
              >
                Logout
              </button>
            </>
          )}
        </nav>
      </header>

      {/* Main content */}
      <main style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 16px',
      }}>
        {view === 'login' && <Login onLoginSuccess={() => {
          const sess = getSession();
          if (sess) setMyUsername(sess.username || null);
          setView('lobby');
        }} />}
        {view === 'lobby' && <Lobby onJoinMatch={handleJoinMatch} />}
        {view === 'game' && matchId && (
          <GamePage matchId={matchId} onLeaveMatch={handleLeaveMatch} />
        )}
        {view === 'leaderboard' && <Leaderboard />}
      </main>

      {/* Footer */}
      <footer style={{
        padding: '12px 24px',
        textAlign: 'center',
        color: 'var(--text-secondary)',
        fontSize: '0.75rem',
        borderTop: '1px solid var(--border)',
      }}>
        Built with Nakama · React · TypeScript · TailwindCSS
      </footer>
    </div>
  );
}

export default App;
