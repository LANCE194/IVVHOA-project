import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import logo from '../assets/village-removebg-preview.png';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await login(email, password);
      // If ProtectedRoute redirected them here, send them back where they
      // were headed. Otherwise fall back to a role-based default.
      const from = location.state?.from?.pathname;
      if (from) {
        navigate(from, { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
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
          <span className="auth-form-category">LOGIN</span>
          <h2 className="auth-form-title">Welcome back!</h2>

          <form onSubmit={handleSubmit}>
            <div className="auth-field-group">
              <label className="auth-field-label">USERNAME</label>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your username"
                required
                autoComplete="email"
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

            {error && (
              <p style={{ color: 'var(--ivgva-red)', fontSize: 13, marginTop: -4, marginBottom: 16 }}>
                {error}
              </p>
            )}

            <button className="btn" type="submit" disabled={loading} style={{ width: '100%', marginTop: 8 }}>
              {loading ? 'Signing in…' : 'Login'}
            </button>

            <div style={{ textAlign: 'center', marginTop: 18 }}>
              <Link to="/forgot-password" style={{ color: 'var(--ivgva-blue)', fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>
                Forgot password?
              </Link>
            </div>
          </form>

        </div>
      </div>
    </div>
  );
}