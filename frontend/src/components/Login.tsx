import React, { useState } from 'react';
import { loginUser, registerUser } from '../lib/nakama';

interface LoginProps {
  onLoginSuccess: () => void;
}

const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('Username and password are required');
      return;
    }

    if (username.length < 3) {
      setError('Username must be at least 3 characters');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (isRegister) {
        await registerUser(username.trim(), password);
      } else {
        await loginUser(username.trim(), password);
      }
      onLoginSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      if (msg.includes('email address is already in use') || msg.includes('already exists')) {
        setError('Username is already taken');
      } else if (msg.includes('not found') || msg.includes('invalid credentials')) {
        setError('Invalid username or password');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="slide-in" style={{ width: '100%', maxWidth: '380px', margin: '0 auto' }}>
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

      <div className="glass-card" style={{ padding: '32px 28px' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '20px', textAlign: 'center' }}>
          {isRegister ? 'Create an Account' : 'Welcome Back'}
        </h2>

        {error && (
          <div style={{
            padding: '12px', borderRadius: '10px',
            background: 'rgba(255,107,107,0.1)', border: '1px solid rgba(255,107,107,0.3)',
            color: 'var(--accent-x)', marginBottom: '20px', fontSize: '0.85rem', textAlign: 'center'
          }}>
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Username
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="Enter your username"
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
              maxLength={20}
              autoComplete="off"
            />
          </div>

          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Password
            </label>
            <input
              type="password"
              className="input-field"
              placeholder="Enter 6+ characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="btn-primary"
            disabled={loading}
            style={{ width: '100%', padding: '14px', fontSize: '1rem' }}
          >
            {loading ? 'Please wait...' : (isRegister ? 'Sign Up' : 'Log In')}
          </button>
        </form>

        <div style={{ marginTop: '20px', textAlign: 'center' }}>
          <button
            type="button"
            onClick={() => { setIsRegister(!isRegister); setError(null); }}
            style={{
              background: 'none', border: 'none', color: '#c084fc',
              fontSize: '0.9rem', cursor: 'pointer', textDecoration: 'underline',
              padding: '4px 8px'
            }}
          >
            {isRegister ? 'Already have an account? Log In' : "Don't have an account? Sign Up"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default Login;
