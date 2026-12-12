import React, { useEffect, useMemo, useState } from 'react';
import { api, saveBlob } from '../api/client.js';
import { loginSlipsCsv, loginSlipsHtml, printHtml } from '../utils/loginSlips.js';
import { useAuth } from '../context/AuthContext.jsx';

const ROLE_LABELS = {
  admin: 'Admin (President)',
  secretary: 'Secretary',
  treasurer: 'Treasurer',
  member: 'Member portal'
};

const EMPTY_FORM = { email: '', username: '', fullName: '', role: 'secretary', memberId: '', password: '' };

const signInName = (u) => u.username || u.email;

// Strong-enough random temporary password the admin can read out or send.
function generatePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint32Array(10));
  const body = Array.from(bytes, (b) => chars[b % chars.length]).join('');
  return `${body}${(bytes[0] % 90) + 10}`;
}

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

export default function Users() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const [members, setMembers] = useState([]);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [form, setForm] = useState(null); // null = closed; otherwise create form
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(null); // { email, password } shown once
  const [query, setQuery] = useState('');
  const [slips, setSlips] = useState(null); // member logins just created in bulk
  const [bulkBusy, setBulkBusy] = useState(false);
  const [siteUrl, setSiteUrl] = useState('');
  const [ownReset, setOwnReset] = useState(null); // { next, confirm } while resetting your own password

  async function load() {
    try {
      const [{ users }, { members }, { settings }] = await Promise.all([api.listUsers(), api.listMembers(), api.getSettings()]);
      setUsers(users);
      setMembers(members);
      const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(window.location.origin);
      setSiteUrl(settings.app_public_url || (local ? '' : window.location.origin));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  const linkedMemberIds = useMemo(() => new Set(users.filter((u) => u.member_id).map((u) => u.member_id)), [users]);
  const availableMembers = members.filter((m) => !linkedMemberIds.has(m.id) && m.status === 'active');
  const filtered = users.filter((u) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [u.email, u.username, u.full_name, u.member_name, u.role].some((v) => v && v.toLowerCase().includes(q));
  });

  function openCreate() {
    setCreated(null);
    setError(null);
    setForm({ ...EMPTY_FORM, password: generatePassword() });
  }

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        email: form.email.trim() || undefined,
        username: form.username.trim() || undefined,
        password: form.password,
        role: form.role,
        fullName: form.fullName || undefined,
        memberId: form.role === 'member' ? form.memberId : undefined
      };
      const { user } = await api.createUser(payload);
      setCreated({ login: signInName(user), password: form.password });
      setForm(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function act(fn, success) {
    setError(null);
    setMessage(null);
    try {
      await fn();
      setMessage(success);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  function resetPassword(u) {
    const password = generatePassword();
    setOwnReset(null);
    act(async () => {
      await api.resetUserPassword(u.id, password);
      setCreated({ login: signInName(u), password, reset: true });
    }, null);
  }

  // Your own account: you choose the new password (it isn't a temporary one).
  async function handleOwnReset(e) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (ownReset.next !== ownReset.confirm) {
      setError('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await api.resetUserPassword(me.id, ownReset.next);
      setOwnReset(null);
      setMessage('Your password was reset. Use the new password next time you sign in, here and on the website / phone app.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function createMemberLogins() {
    const n = availableMembers.length;
    if (!window.confirm(`Create logins for ${n} member${n === 1 ? '' : 's'} without one? Each gets a username from their name and a temporary password you can print as slips.`)) return;
    setBulkBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { created: rows } = await api.createMemberLogins('all');
      setSlips(rows);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBulkBusy(false);
    }
  }

  const slipSite = siteUrl || 'Ask the HOA office for the website address';

  return (
    <div className="page page-wide">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0 }}>User Accounts</h1>
          <p style={{ color: 'var(--ivgva-muted)', fontSize: 14, margin: '4px 0 0' }}>
            Logins for officers and members. New accounts must choose their own password at first login.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {availableMembers.length > 0 && (
            <button className="btn-outline" onClick={createMemberLogins} disabled={bulkBusy}>
              {bulkBusy ? 'Creating…' : `Create member logins (${availableMembers.length})`}
            </button>
          )}
          <button className="btn" onClick={openCreate}>+ New account</button>
        </div>
      </div>

      {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}
      {message && <p style={{ color: 'var(--ivgva-success)', fontSize: 13 }}>{message}</p>}

      {slips && (
        <div className="card" style={{ marginTop: 16, borderLeft: '4px solid var(--ivgva-success)' }}>
          <strong>{slips.length} member login{slips.length === 1 ? '' : 's'} created.</strong> Print the sign-in slips or download the list now —
          temporary passwords are shown only this once. Members choose their own password at first sign-in.
          {!siteUrl && (
            <p style={{ fontSize: 12, color: 'var(--ivgva-muted)', margin: '6px 0 0' }}>
              Tip: set the member website address under Settings → Email so it's printed on the slips.
            </p>
          )}
          <div style={{ display: 'flex', gap: 8, margin: '10px 0' }}>
            <button className="btn" onClick={() => printHtml(loginSlipsHtml(slips, slipSite))}>Print sign-in slips</button>
            <button className="btn-outline" onClick={() => saveBlob(new Blob(['\ufeff' + loginSlipsCsv(slips, slipSite)], { type: 'text/csv;charset=utf-8' }), 'member-logins.csv')}>Download list (CSV)</button>
            <button className="btn-ghost" onClick={() => { if (window.confirm('Hide the temporary passwords? They cannot be shown again (you can still reset a password later).')) setSlips(null); }}>Dismiss</button>
          </div>
          <div className="table-wrapper" style={{ maxHeight: 300, overflow: 'auto' }}>
            <table className="table table-stack">
              <thead><tr><th>Member</th><th>Username</th><th>Temporary password</th></tr></thead>
              <tbody>
                {slips.map((r) => (
                  <tr key={r.userId}><td>{r.name}</td><td style={{ fontFamily: 'monospace' }}>{r.username}</td><td style={{ fontFamily: 'monospace' }}>{r.password}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {ownReset && (
        <form className="card" onSubmit={handleOwnReset} style={{ marginTop: 16, borderLeft: '4px solid var(--ivgva-navy)', maxWidth: 460 }}>
          <strong>Reset your password</strong>
          <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', margin: '4px 0 10px' }}>
            Signed in as {signInName(me || {})}. The new password works right away on this app, the website and the phone app.
          </p>
          <label className="auth-field-label" htmlFor="own-new">NEW PASSWORD</label>
          <input id="own-new" className="input" type="password" value={ownReset.next} onChange={(e) => setOwnReset((f) => ({ ...f, next: e.target.value }))} required minLength={8} autoComplete="new-password" style={{ marginBottom: 10 }} />
          <label className="auth-field-label" htmlFor="own-confirm">CONFIRM NEW PASSWORD</label>
          <input id="own-confirm" className="input" type="password" value={ownReset.confirm} onChange={(e) => setOwnReset((f) => ({ ...f, confirm: e.target.value }))} required autoComplete="new-password" />
          <p style={{ fontSize: 12, color: 'var(--ivgva-muted)' }}>At least 8 characters, with a letter and a number.</p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="btn-outline" onClick={() => setOwnReset(null)}>Cancel</button>
            <button className="btn" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save password'}</button>
          </div>
        </form>
      )}

      {created && (
        <div className="card" style={{ marginTop: 16, borderLeft: '4px solid var(--ivgva-success)' }}>
          <strong>{created.reset ? 'Password reset.' : 'Account created.'}</strong> Give these sign-in details to the person —
          the password is shown only once and must be changed at first login.
          <div style={{ fontFamily: 'monospace', marginTop: 8, fontSize: 14 }}>
            Sign in as: {created.login}<br />Temporary password: {created.password}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button
              className="btn-outline"
              onClick={() => navigator.clipboard?.writeText(`Sign in as: ${created.login}\nTemporary password: ${created.password}`)}
            >Copy</button>
            <button className="btn-ghost" onClick={() => setCreated(null)}>Dismiss</button>
          </div>
        </div>
      )}

      {form && (
        <form className="card" onSubmit={handleCreate} style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>New account</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Role
              <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {form.role === 'member' ? (
              <label style={{ fontSize: 13, fontWeight: 600 }}>
                Member record
                <select className="input" required value={form.memberId} onChange={(e) => {
                  const m = members.find((x) => x.id === e.target.value);
                  setForm({ ...form, memberId: e.target.value, email: form.email || m?.email || '', fullName: m?.full_name || '' });
                }}>
                  <option value="">Select a member…</option>
                  {availableMembers.map((m) => <option key={m.id} value={m.id}>{m.full_name}{m.address ? ` — ${m.address}` : ''}</option>)}
                </select>
              </label>
            ) : (
              <label style={{ fontSize: 13, fontWeight: 600 }}>
                Full name
                <input className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
              </label>
            )}
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Username
              <input
                className="input"
                autoCapitalize="none"
                placeholder={form.role === 'member' ? 'Leave blank to use their name' : 'e.g. secretary'}
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })}
              />
            </label>
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Email {form.role === 'member' ? '(optional)' : '(optional if a username is set)'}
              <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Temporary password
              <div style={{ display: 'flex', gap: 6 }}>
                <input className="input" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} style={{ fontFamily: 'monospace' }} />
                <button type="button" className="btn-outline" onClick={() => setForm({ ...form, password: generatePassword() })} title="Generate">↻</button>
              </div>
            </label>
          </div>
          {form.role === 'member' && availableMembers.length === 0 && (
            <p style={{ fontSize: 13, color: 'var(--ivgva-muted)' }}>Every active member already has a login. Add members first under Members.</p>
          )}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
            <button type="button" className="btn-outline" onClick={() => setForm(null)}>Cancel</button>
            <button className="btn" type="submit" disabled={saving}>{saving ? 'Creating…' : 'Create account'}</button>
          </div>
        </form>
      )}

      <div className="card" style={{ marginTop: 16 }}>
        <input className="input" placeholder="Search by name, email or role…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ maxWidth: 320, marginBottom: 12 }} />
        <div className="table-wrapper">
          <table className="table table-stack">
            <thead>
              <tr>
                <th>Name</th>
                <th>Sign-in</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last login</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="table-empty">No accounts found.</td></tr>
              )}
              {filtered.map((u) => {
                const isMe = u.id === me?.id;
                const locked = u.locked_until && new Date(u.locked_until) > new Date();
                return (
                  <tr key={u.id}>
                    <td>{u.full_name || u.member_name || '—'}{isMe && <span className="badge badge-info" style={{ marginLeft: 6 }}>You</span>}</td>
                    <td>
                      {u.username && <div style={{ fontFamily: 'monospace' }}>{u.username}</div>}
                      {u.email && <div style={{ fontSize: u.username ? 12 : undefined, color: u.username ? 'var(--ivgva-muted)' : undefined }}>{u.email}</div>}
                    </td>
                    <td>
                      <select
                        className="input"
                        value={u.role}
                        disabled={isMe || u.role === 'member'}
                        onChange={(e) => act(() => api.updateUser(u.id, { role: e.target.value }), 'Role updated.')}
                        style={{ padding: '4px 8px', minWidth: 140 }}
                      >
                        {Object.entries(ROLE_LABELS)
                          .filter(([value]) => value !== 'member' || u.role === 'member')
                          .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </td>
                    <td>
                      {!u.is_active && <span className="badge badge-danger">Disabled</span>}
                      {u.is_active && locked && <span className="badge badge-warning">Locked</span>}
                      {u.is_active && !locked && u.must_change_password ? <span className="badge badge-default">Temp password</span> : null}
                      {u.is_active && !locked && !u.must_change_password && <span className="badge badge-success">Active</span>}
                    </td>
                    <td style={{ fontSize: 13 }}>{formatDate(u.last_login_at)}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {locked && <button className="btn-ghost" onClick={() => act(() => api.unlockUser(u.id), 'Account unlocked.')}>Unlock</button>}
                      <button className="btn-ghost" onClick={() => (isMe ? (setCreated(null), setOwnReset({ next: '', confirm: '' })) : resetPassword(u))}>Reset password</button>
                      {!isMe && (
                        <button
                          className="btn-ghost"
                          onClick={() => act(() => api.updateUser(u.id, { isActive: !u.is_active }), u.is_active ? 'Account disabled.' : 'Account enabled.')}
                        >{u.is_active ? 'Disable' : 'Enable'}</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
