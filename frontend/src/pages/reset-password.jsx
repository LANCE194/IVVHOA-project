import React, { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { api } from '../api/client.js';
import logo from '../assets/village-removebg-preview.png';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      await api.resetPassword(token, password);
      setDone(true);
      setTimeout(() => navigate('/login'), 2000);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-split-wrapper">
      <div className="auth-left-banner">
        <div className="auth-logo-wrapper">
          <img src={logo} alt="IVVHOA Seal" className="auth-logo-img" />
        </div>
        <h1 className="auth-brand-title">IVVHOA SYSTEM</h1>
        <p className="auth-brand-subtitle">
          Isla Verde Village Homeowners Association
        </p>
      </div>

      <div className="auth-right-form">
        <div className="auth-form-card">
          <span className="auth-form-category">SECURITY</span>
          <h2 className="auth-form-title">Reset Password</h2>

          {!token && (
            <p style={{ color: 'var(--ivgva-red)', fontSize: 14, marginBottom: 20 }}>
              Missing reset token. Use the link from your email, or <Link to="/forgot-password" style={{ color: 'var(--ivgva-blue)' }}>request a new one</Link>.
            </p>
          )}

          {done ? (
            <p style={{ fontSize: 14, color: 'var(--ivgva-green)', fontWeight: 600 }}>
              Password updated successfully! Redirecting to login…
            </p>
          ) : (
            token && (
              <form onSubmit={handleSubmit}>
                <div className="auth-field-group">
                  <label className="auth-field-label">NEW PASSWORD</label>
                  <input
                    className="input"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter new password"
                    required
                  />
                </div>

                <div className="auth-field-group">
                  <label className="auth-field-label">CONFIRM PASSWORD</label>
                  <input
                    className="input"
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="Confirm new password"
                    required
                  />
                </div>

                {error && (
                  <p style={{ color: 'var(--ivgva-red)', fontSize: 13, marginTop: -4, marginBottom: 16 }}>
                    {error}
                  </p>
                )}

                <button className="btn" type="submit" disabled={loading} style={{ width: '100%', marginTop: 8 }}>
                  {loading ? 'Updating…' : 'Update Password'}
                </button>
              </form>
            )
          )}

        </div>
      </div>
    </div>
  );
}

