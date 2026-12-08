import React, { useEffect, useState } from 'react';
import { api } from '../api/client.js';

const row = { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--ivgva-border)', fontSize: 14 };

function size(bytes) {
  if (!bytes) return '0 KB';
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

// Settings → Data & Storage: permanent data (database + backups) versus
// temporary data (drafts, reset links, uploads) that expires on its own.
export default function StorageCard() {
  const [backups, setBackups] = useState(null);
  const [temp, setTemp] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState(null);

  async function load() {
    try {
      const [b, t] = await Promise.all([api.listBackups(), api.tempStats()]);
      setBackups(b);
      setTemp(t.temp);
    } catch (err) {
      setError(err.message);
    }
  }
  useEffect(() => { load(); }, []);

  async function run(fn, success) {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const r = await fn();
      setMsg(typeof success === 'function' ? success(r) : success);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const latest = backups?.backups?.[0];

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>Data & Storage</h3>

      <h4 style={{ margin: '8px 0 4px' }}>Permanent data</h4>
      <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', margin: '0 0 6px' }}>
        Members, events, attendance, penalties, payments, accounts and the audit trail. Stored in the local database
        (and in Turso when cloud sync is on). A local backup is made automatically every day; the newest 20 are kept.
      </p>
      <div style={row}><span>Local backups</span><span>{backups ? backups.backups.length : '…'}</span></div>
      <div style={row}><span>Latest backup</span><span>{latest ? `${new Date(latest.createdAt).toLocaleString()} (${size(latest.size)})` : 'none yet'}</span></div>

      <h4 style={{ margin: '16px 0 4px' }}>Temporary data</h4>
      <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', margin: '0 0 6px' }}>
        Form drafts, password-reset links and uploaded import files. Kept only on this device and deleted automatically when they expire.
      </p>
      <div style={row}><span>Temporary entries</span><span>{temp ? `${temp.entries} (${size(temp.bytes)})` : '…'}</span></div>

      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <button className="btn" disabled={busy} onClick={() => run(() => api.runBackup(), (r) => `Backup saved: ${r.file}`)}>Back up now</button>
        <button className="btn-outline" disabled={busy} onClick={() => run(() => api.exportBackup(), 'Export downloaded.')}>Export to Excel</button>
        <button className="btn-outline" disabled={busy} onClick={() => run(() => api.runCleanup(), (r) => `Cleaned up ${r.report.tempExpired + r.report.passwordResets + r.report.staleUploads} expired item(s).`)}>Clear expired temporary data</button>
        {window.electronAPI?.openDataFolder && (
          <button className="btn-ghost" onClick={() => window.electronAPI.openDataFolder()}>Open data folder</button>
        )}
      </div>

      <h4 style={{ margin: '16px 0 4px' }}>Bring in data from a previous version</h4>
      <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', margin: '0 0 6px' }}>
        Choose an AttendTrack database file (<code>ivgva.db</code>) from an older installation — for example the previous desktop
        app's <code>%APPDATA%\ivvhoa-attendtrack-desktop\data</code> folder. Members, QR passes, accounts and records are added;
        nothing here is overwritten and a backup is made first.
      </p>
      <label className="btn-outline" style={{ display: 'inline-block', cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 }}>
        Import database file…
        <input
          type="file"
          accept=".db,.sqlite,.sqlite3"
          style={{ display: 'none' }}
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            run(() => api.importDatabase(file), (r) => {
              const t = r.report.tables;
              const parts = Object.entries(t).filter(([, v]) => v.imported).map(([k, v]) => `${v.imported} ${k.replace(/_/g, ' ')}`);
              return parts.length ? `Imported ${parts.join(', ')}.` : 'Nothing new to import — everything in that file is already here.';
            });
          }}
        />
      </label>

      {msg && <p style={{ color: 'var(--ivgva-success)', fontSize: 13, marginBottom: 0 }}>{msg}</p>}
      {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13, marginBottom: 0 }}>{error}</p>}
    </div>
  );
}
