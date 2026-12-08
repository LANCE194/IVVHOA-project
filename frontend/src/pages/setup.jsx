import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import logo from '../assets/village-removebg-preview.png';

// First-run setup: creates the association's real administrator account.
// Only available while the installation has no accounts at all.
export default function Setup() {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState(null);
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let timer;
    const check = () => api.setupStatus()
      .then((s) => {
        setStatus(s);
        if (s.waitingForSync) timer = setTimeout(check, 2000);
      })
      .catch((e) => setError(e.message));
    check();
    return () => clearTimeout(timer);
  }, []);

  if (status && !status.needsSetup && !status.waitingForSync) return <Navigate to="/login" replace />;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const { token, user } = await api.runSetup({ fullName: form.fullName, email: form.email, password: form.password });
      setSession(token, user);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="auth-split-wrapper">
      <div className="auth-left-banner">
        <div className="auth-logo-wrapper">
          <img src={logo} alt="IVVHOA Seal" className="auth-logo-img" />
        </div>
        <h1 className="auth-brand-title">IVVHOA SYSTEM</h1>
        <p className="auth-brand-subtitle">Isla Verde Village Homeowners Association</p>
      </div>

      <div className="auth-right-form">
        <div className="auth-form-card">
          <span className="auth-form-category">FIRST-TIME SETUP</span>
          <h2 className="auth-form-title">Create the administrator account</h2>

          {!status && !error && <p style={{ fontSize: 14 }}>Checking installation…</p>}
          {status?.waitingForSync && (
            <p style={{ fontSize: 14, color: 'var(--ivgva-muted)' }}>
              Downloading your association's data from the cloud. This page will continue automatically…
            </p>
          )}

          {status?.needsSetup && (
            <form onSubmit={handleSubmit}>
              <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', marginTop: 0 }}>
                This is a new installation. The account you create here is the association president's
                (full access). Officers and members get their own logins later from <b>Settings → Users</b>.
              </p>
              <div className="auth-field-group">
                <label className="auth-field-label" htmlFor="setup-name">FULL NAME</label>
                <input id="setup-name" className="input" value={form.fullName} onChange={set('fullName')} required autoComplete="name" />
              </div>
              <div className="auth-field-group">
                <label className="auth-field-label" htmlFor="setup-email">EMAIL</label>
                <input id="setup-email" className="input" type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
              </div>
              <div className="auth-field-group">
                <label className="auth-field-label" htmlFor="setup-pass">PASSWORD</label>
                <input id="setup-pass" className="input" type="password" value={form.password} onChange={set('password')} required minLength={8} autoComplete="new-password" />
              </div>
              <div className="auth-field-group">
                <label className="auth-field-label" htmlFor="setup-confirm">CONFIRM PASSWORD</label>
                <input id="setup-confirm" className="input" type="password" value={form.confirm} onChange={set('confirm')} required autoComplete="new-password" />
              </div>
              <p style={{ fontSize: 12, color: 'var(--ivgva-muted)', marginTop: -6 }}>At least 8 characters, with a letter and a number.</p>
              {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}
              <button className="btn" type="submit" disabled={saving} style={{ width: '100%', marginTop: 8 }}>
                {saving ? 'Creating account…' : 'Create account & continue'}
              </button>
            </form>
          )}
          {!status?.needsSetup && error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}
        </div>
      </div>
    </div>
  );
}
