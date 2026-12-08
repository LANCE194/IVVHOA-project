import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';

function ago(iso) {
  if (!iso) return 'never';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return new Date(iso).toLocaleString();
}

const row = { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--ivgva-border)', fontSize: 14 };

// Settings → Cloud Sync: links this installation's local database
// (better-sqlite3) to a Turso database so desktop and web share the same data.
export default function CloudSyncCard() {
  const [status, setStatus] = useState(null);
  const [form, setForm] = useState({ url: '', authToken: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [siteUrl, setSiteUrl] = useState('');
  const [siteMsg, setSiteMsg] = useState(null);
  useEffect(() => { api.getSettings().then((d) => setSiteUrl(d.settings.app_public_url || '')).catch(() => {}); }, []);
  async function saveSite(e) {
    e.preventDefault();
    setSiteMsg(null);
    try {
      const { settings } = await api.updateSettings({ app_public_url: siteUrl.trim() });
      setSiteUrl(settings.app_public_url || '');
      setSiteMsg('Saved.');
    } catch (err) {
      setSiteMsg(err.message);
    }
  }

  const refresh = useCallback(() => api.syncStatus().then((d) => setStatus(d.sync)).catch((e) => setError(e.message)), []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [refresh]);

  async function run(fn) {
    setBusy(true);
    setError(null);
    try {
      const d = await fn();
      if (d?.sync) setStatus(d.sync);
      return true;
    } catch (err) {
      setError(err.message);
      if (err.data?.sync) setStatus(err.data.sync);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function connect(e) {
    e.preventDefault();
    if (await run(() => api.configureSync(form.url, form.authToken))) {
      setEditing(false);
      setForm({ url: '', authToken: '' });
    }
  }

  function disconnect() {
    if (!window.confirm('Stop syncing this device with the cloud? Local data stays on this device.')) return;
    run(() => api.disableSync());
  }

  if (!status) {
    return <div className="card" style={{ marginBottom: 16 }}><h3 style={{ marginTop: 0 }}>Cloud Sync</h3>{error || 'Loading…'}</div>;
  }

  const healthy = status.enabled && !status.lastError && status.bootstrapped;
  const badge = !status.enabled
    ? <span className="badge badge-default">Local only</span>
    : healthy
      ? <span className="badge badge-success">{status.syncing ? 'Syncing…' : 'Connected'}</span>
      : <span className="badge badge-warning">{status.lastError ? 'Offline — will retry' : 'Connecting…'}</span>;

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0 }}>Cloud Sync (Turso)</h3>
        {badge}
      </div>
      <p style={{ fontSize: 13, color: 'var(--ivgva-muted)' }}>
        Data is always saved on this device first, so the app keeps working offline. When cloud sync is on,
        changes are copied to your Turso database and shared with every other device and the website.
      </p>

      {status.enabled && (
        <>
          <div style={row}><span>Database</span><span style={{ fontFamily: 'monospace' }}>{status.url}</span></div>
          <div style={row}><span>Last upload</span><span>{ago(status.lastPushAt)}</span></div>
          <div style={row}><span>Last download</span><span>{ago(status.lastPullAt)}</span></div>
          <div style={row}><span>Changes waiting to upload</span><span>{status.pending}</span></div>
          {status.lastError && (
            <div style={{ ...row, color: 'var(--ivgva-red)' }}><span>Last error</span><span style={{ textAlign: 'right' }}>{status.lastError}</span></div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <button className="btn" disabled={busy} onClick={() => run(() => api.syncNow())}>{busy ? 'Working…' : 'Sync now'}</button>
            {status.source === 'settings' && <button className="btn-outline" disabled={busy} onClick={disconnect}>Disconnect</button>}
            {status.source === 'env' && <span style={{ fontSize: 12, color: 'var(--ivgva-muted)', alignSelf: 'center' }}>Configured by the server's environment variables.</span>}
          </div>
        </>
      )}

      {!status.enabled && !editing && (
        <button className="btn" onClick={() => setEditing(true)}>Connect to Turso</button>
      )}

      {!status.enabled && editing && (
        <form onSubmit={connect} style={{ display: 'grid', gap: 10 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Database URL
            <input className="input" placeholder="libsql://your-db-name-your-org.turso.io" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} required />
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Auth token
            <input className="input" type="password" placeholder="eyJhbGciOi…" value={form.authToken} onChange={(e) => setForm({ ...form, authToken: e.target.value })} />
          </label>
          <p style={{ fontSize: 12, color: 'var(--ivgva-muted)', margin: 0 }}>
            Get both from the Turso dashboard, or run <code>turso db show &lt;name&gt; --url</code> and <code>turso db tokens create &lt;name&gt;</code>.
            Use the same database on every device. The first device uploads its data; new devices download it.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" type="submit" disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>
            <button className="btn-outline" type="button" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      )}

      {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13, marginBottom: 0 }}>{error}</p>}

      <form onSubmit={saveSite} style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--ivgva-border)' }}>
        <label style={{ fontSize: 13, fontWeight: 600, display: 'grid', gap: 4 }}>
          Member website address — printed on members' sign-in slips
          <span style={{ display: 'flex', gap: 8 }}>
            <input className="input" placeholder="https://ivvhoa-members.onrender.com" value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} />
            <button className="btn-outline" type="submit">Save</button>
          </span>
        </label>
        {siteMsg && <p style={{ fontSize: 12, margin: '6px 0 0', color: siteMsg === 'Saved.' ? 'var(--ivgva-success)' : 'var(--ivgva-red)' }}>{siteMsg}</p>}
      </form>
    </div>
  );
}
