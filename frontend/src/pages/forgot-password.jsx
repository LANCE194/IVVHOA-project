import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import logo from '../assets/village-removebg-preview.png';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.forgotPassword(email);
      setSent(res.message || 'If that email is registered, a reset link has been sent. Check your inbox.');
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
          <span className="auth-form-category">RECOVERY</span>
          <h2 className="auth-form-title">Forgot Password</h2>

          {sent ? (
            <div>
              <p style={{ fontSize: 14, color: 'var(--ivgva-navy)', lineHeight: 1.6, marginBottom: 24 }}>
                {sent}
              </p>
              <div style={{ textAlign: 'center' }}>
                <Link to="/login" style={{ color: 'var(--ivgva-blue)', fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>
                  Back to login
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="auth-field-group">
                <label className="auth-field-label">EMAIL ADDRESS</label>
                <input
                  className="input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your registered email"
                  required
                />
              </div>

              {error && (
                <p style={{ color: 'var(--ivgva-red)', fontSize: 13, marginTop: -4, marginBottom: 16 }}>
                  {error}
                </p>
              )}

              <button className="btn" type="submit" disabled={loading} style={{ width: '100%', marginTop: 8 }}>
                {loading ? 'Sending…' : 'Send Reset Link'}
              </button>

              <div style={{ textAlign: 'center', marginTop: 18 }}>
                <Link to="/login" style={{ color: 'var(--ivgva-blue)', fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>
                  Back to login
                </Link>
              </div>
            </form>
          )}

        </div>
      </div>
    </div>
  );
}

