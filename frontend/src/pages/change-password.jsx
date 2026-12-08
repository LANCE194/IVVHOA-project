import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth, homePathFor } from '../context/AuthContext.jsx';

// Used both voluntarily and when an account is still on a temporary or
// legacy default password (the server blocks everything else until then).
export default function ChangePassword() {
  const { user, setSession, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const forced = !!user?.mustChangePassword;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    if (form.next !== form.confirm) {
      setError('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const { token, user: updated } = await api.changePassword(form.current, form.next);
      setSession(token, updated);
      navigate(homePathFor(updated), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <form className="card" onSubmit={handleSubmit} style={{ width: '100%', maxWidth: 420 }}>
        <h2 style={{ marginTop: 0 }}>{forced ? 'Choose a new password' : 'Change password'}</h2>
        {forced && (
          <p style={{ fontSize: 13, color: 'var(--ivgva-muted)' }}>
            Your account ({user?.username || user?.email}) is using a temporary password. Please set your own before continuing.
          </p>
        )}
        <label className="auth-field-label" htmlFor="cp-current">CURRENT PASSWORD</label>
        <input id="cp-current" className="input" type="password" value={form.current} onChange={set('current')} required autoComplete="current-password" style={{ marginBottom: 12 }} />
        <label className="auth-field-label" htmlFor="cp-new">NEW PASSWORD</label>
        <input id="cp-new" className="input" type="password" value={form.next} onChange={set('next')} required minLength={8} autoComplete="new-password" style={{ marginBottom: 12 }} />
        <label className="auth-field-label" htmlFor="cp-confirm">CONFIRM NEW PASSWORD</label>
        <input id="cp-confirm" className="input" type="password" value={form.confirm} onChange={set('confirm')} required autoComplete="new-password" />
        <p style={{ fontSize: 12, color: 'var(--ivgva-muted)' }}>At least 8 characters, with a letter and a number.</p>
        {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
          {forced
            ? <button type="button" className="btn-outline" onClick={logout}>Log out</button>
            : <button type="button" className="btn-outline" onClick={() => navigate(-1)}>Cancel</button>}
          <button className="btn" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save password'}</button>
        </div>
      </form>
    </div>
  );
}
