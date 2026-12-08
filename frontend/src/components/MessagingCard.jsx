import React, { useEffect, useState } from 'react';
import { api } from '../api/client.js';

const KEYS = ['email_enabled', 'email_host', 'email_port', 'email_secure', 'email_user', 'email_pass', 'email_from',
  'sms_enabled', 'sms_provider', 'sms_api_key', 'sms_sender_id', 'app_public_url'];

const field = { fontSize: 13, fontWeight: 600, display: 'grid', gap: 4 };
const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 };

// Settings → Email & SMS: SMTP for password-reset links and QR passes,
// Semaphore for SMS announcements.
export default function MessagingCard() {
  const [v, setV] = useState(null);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState(null);
  const [testTo, setTestTo] = useState({ email: '', sms: '' });

  async function load() {
    const [{ settings }, st] = await Promise.all([api.getSettings(), api.notificationStatus()]);
    setV(Object.fromEntries(KEYS.map((k) => [k, settings[k] ?? ''])));
    setStatus(st);
  }
  useEffect(() => { load().catch((e) => setError(e.message)); }, []);

  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? String(e.target.checked) : e.target.value }));

  async function run(fn, ok) {
    setBusy(true);
    setMsg(null);
    setError(null);
    try {
      await fn();
      setMsg(ok);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const save = () => run(() => api.updateSettings({ ...v, sms_provider: v.sms_enabled === 'true' ? 'semaphore' : v.sms_provider }), 'Email & SMS settings saved.');

  if (!v) return <div className="card" style={{ marginBottom: 16 }}><h3 style={{ marginTop: 0 }}>Email & SMS</h3>{error || 'Loading…'}</div>;

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0 }}>Email & SMS</h3>
        <span style={{ display: 'flex', gap: 6 }}>
          <span className={`badge ${status?.email ? 'badge-success' : 'badge-default'}`}>Email {status?.email ? 'on' : 'off'}</span>
          <span className={`badge ${status?.sms ? 'badge-success' : 'badge-default'}`}>SMS {status?.sms ? 'on' : 'off'}</span>
        </span>
      </div>
      <p style={{ fontSize: 13, color: 'var(--ivgva-muted)' }}>
        Email sends password-reset links and members' QR passes. SMS sends announcements through Semaphore.
      </p>

      <h4 style={{ margin: '8px 0' }}>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={v.email_enabled === 'true'} onChange={set('email_enabled')} /> Email (SMTP)
        </label>
      </h4>
      <div style={grid}>
        <label style={field}>SMTP host<input className="input" placeholder="smtp.gmail.com" value={v.email_host} onChange={set('email_host')} /></label>
        <label style={field}>Port<input className="input" placeholder="587" value={v.email_port} onChange={set('email_port')} /></label>
        <label style={field}>Username<input className="input" autoComplete="off" value={v.email_user} onChange={set('email_user')} /></label>
        <label style={field}>Password / app password<input className="input" type="password" autoComplete="new-password" value={v.email_pass} onChange={set('email_pass')} /></label>
        <label style={field}>From address<input className="input" placeholder="IVVHOA <hoa@example.com>" value={v.email_from} onChange={set('email_from')} /></label>
        <label style={{ ...field, alignContent: 'end' }}>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
            <input type="checkbox" checked={v.email_secure === 'true'} onChange={set('email_secure')} /> Use SSL (port 465)
          </span>
        </label>
      </div>
      <p style={{ fontSize: 12, color: 'var(--ivgva-muted)' }}>
        Gmail: host smtp.gmail.com, port 587, your Gmail address, and an App Password (Google Account → Security → App passwords).
      </p>
      <label style={{ ...field, marginBottom: 8 }}>
        Member website address — printed on members' sign-in slips and used in their email links
        <input className="input" placeholder="https://ivvhoa-members.example.com" value={v.app_public_url} onChange={set('app_public_url')} />
      </label>

      <h4 style={{ margin: '16px 0 8px' }}>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={v.sms_enabled === 'true'} onChange={set('sms_enabled')} /> SMS (Semaphore)
        </label>
      </h4>
      <div style={grid}>
        <label style={field}>Semaphore API key<input className="input" type="password" autoComplete="off" value={v.sms_api_key} onChange={set('sms_api_key')} /></label>
        <label style={field}>Sender name<input className="input" placeholder="IVVHOA (must be approved by Semaphore)" value={v.sms_sender_id} onChange={set('sms_sender_id')} /></label>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn" disabled={busy} onClick={save}>Save email & SMS</button>
        <input className="input" style={{ maxWidth: 220 }} type="email" placeholder="test@example.com" value={testTo.email} onChange={(e) => setTestTo({ ...testTo, email: e.target.value })} />
        <button className="btn-outline" disabled={busy || !status?.email} onClick={() => run(() => api.testEmail(testTo.email || undefined), 'Test email sent.')}>Send test email</button>
        <input className="input" style={{ maxWidth: 160 }} placeholder="09171234567" value={testTo.sms} onChange={(e) => setTestTo({ ...testTo, sms: e.target.value })} />
        <button className="btn-outline" disabled={busy || !status?.sms || !testTo.sms} onClick={() => run(() => api.testSms(testTo.sms), 'Test SMS sent.')}>Send test SMS</button>
      </div>
      <p style={{ fontSize: 12, color: 'var(--ivgva-muted)', margin: '6px 0 0' }}>Save first, then send a test.</p>
      {msg && <p style={{ color: 'var(--ivgva-success)', fontSize: 13, marginBottom: 0 }}>{msg}</p>}
      {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13, marginBottom: 0 }}>{error}</p>}
    </div>
  );
}
