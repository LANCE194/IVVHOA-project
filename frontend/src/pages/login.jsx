import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth, homePathFor } from '../context/AuthContext.jsx';
import { api } from '../api/client.js';
import logo from '../assets/village-removebg-preview.png';
import GetTheApp from '../components/GetTheApp.jsx';

export default function Login() {
  const { login, notice, portal } = useAuth();
  const [notReady, setNotReady] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(''); // username or email
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  // Visitor demo website only: sample accounts to try (none on the real system).
  const [demoAccounts, setDemoAccounts] = useState(null);
  useEffect(() => { api.health().then((h) => { if (h.demo) setDemoAccounts(h.demoAccounts || []); }).catch(() => {}); }, []);

  // While the person types, download the first screen they'll see after
  // signing in, so "Login" goes straight to it instead of loading it then.
  useEffect(() => {
    const t = setTimeout(() => {
      const pages = portal === 'members'
        ? [() => import('./member-portal/dashboard.jsx')]
        : [() => import('./dashboard.jsx'), () => import('./member-portal/dashboard.jsx'), () => import('./TreasurerDashboard.jsx')];
      pages.forEach((load) => load().catch(() => {}));
    }, 800);
    return () => clearTimeout(t);
  }, [portal]);

  // Brand-new installation with no accounts yet → first-run setup.
  useEffect(() => {
    api.setupStatus()
      .then((s) => {
        if (s.needsSetup || s.waitingForSync) navigate('/setup', { replace: true });
        setNotReady(!!s.portalNotReady);
      })
      .catch(() => {});
  }, [navigate]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await login(email, password);
      // If ProtectedRoute redirected them here, send them back where they
      // were headed. Otherwise fall back to a role-based default.
      const from = location.state?.from?.pathname;
      if (user.mustChangePassword) {
        navigate('/change-password', { replace: true });
      } else {
        navigate(from || homePathFor(user), { replace: true });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-split-wrapper">
      {/* Left Banner Section */}
      <div className="auth-left-banner">
        <div className="auth-logo-wrapper">
          <img
            src={logo}
            alt="IVVHOA Seal"
            className="auth-logo-img"
          />
        </div>
        <h1 className="auth-brand-title">IVVHOA SYSTEM</h1>
        <p className="auth-brand-subtitle">
          Isla Verde Village Homeowners Association
        </p>
      </div>

      {/* Right Form Section */}
      <div className="auth-right-form">
        <div className="auth-form-card">
          <span className="auth-form-category">
            {portal === 'members' ? 'MEMBER PORTAL' : portal === 'officers' ? 'OFFICER PORTAL' : 'LOGIN'}
          </span>
          <h2 className="auth-form-title">Welcome back!</h2>
          {portal === 'members' && (
            <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', marginTop: -6, marginBottom: 16 }}>
              Sign in with the username on the slip from the HOA office to see your attendance, penalties, payments and QR pass.
            </p>
          )}
          {notReady && (
            <p style={{ fontSize: 13, color: 'var(--ivgva-red)', marginTop: 0, marginBottom: 16 }}>
              The member portal isn't connected to the association's records yet. Please try again later.
            </p>
          )}

          <form onSubmit={handleSubmit}>
            <div className="auth-field-group">
              <label className="auth-field-label">USERNAME OR EMAIL</label>
              <input
                className="input"
                type="text"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={portal === 'officers' ? 'Email or username' : 'e.g. juan.delacruz'}
                required
                autoComplete="username"
              />
            </div>

            <div className="auth-field-group">
              <label className="auth-field-label">PASSWORD</label>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                autoComplete="current-password"
              />
            </div>

            {notice && !error && (
              <p style={{ color: 'var(--ivgva-muted)', fontSize: 13, marginTop: -4, marginBottom: 16 }}>{notice}</p>
            )}

            {error && (
              <p style={{ color: 'var(--ivgva-red)', fontSize: 13, marginTop: -4, marginBottom: 16 }}>
                {error}
              </p>
            )}

            <button className="btn" type="submit" disabled={loading} style={{ width: '100%', marginTop: 8 }}>
              {loading ? 'Signing in…' : 'Login'}
            </button>

            <p style={{ textAlign: 'center', marginTop: 18, marginBottom: 0, fontSize: 13, color: 'var(--ivgva-muted)' }}>
              Forgot your password? Ask the president to reset it.
            </p>
          </form>

          {demoAccounts && (
            <div data-testid="demo-accounts" style={{ marginTop: 20, padding: 14, borderRadius: 12, border: '1px dashed rgba(124,58,237,0.7)', background: 'rgba(124,58,237,0.08)' }}>
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.5, color: '#a78bfa', marginBottom: 4 }}>VISITOR DEMO</div>
              <p style={{ fontSize: 13, margin: '0 0 10px', color: 'var(--ivgva-muted)' }}>
                Try the system with sample data. Click an account to fill it in, then press Login.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {demoAccounts.map((a) => (
                  <button key={a.username} type="button" className="btn-outline" style={{ fontSize: 13, padding: '0.45em 0.6em' }}
                    onClick={() => { setEmail(a.username); setPassword(a.password); setError(null); }}>
                    {a.label}
                  </button>
                ))}
              </div>
              <p style={{ fontSize: 12, margin: '10px 0 0', color: 'var(--ivgva-muted)' }}>
                Username: <code>{demoAccounts[0]?.username.split('.')[0]}.president</code> / <code>.secretary</code> / <code>.treasurer</code> / <code>.member</code> · Password: <code>{demoAccounts[0]?.password}</code>
              </p>
            </div>
          )}

          <GetTheApp />
        </div>
      </div>
    </div>
  );
}