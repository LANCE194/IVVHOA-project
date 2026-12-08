import React, { useState } from 'react';
import { api } from '../api/client.js';

const ACTION_BADGE = {
  create: <span className="badge badge-success">New</span>,
  skip: <span className="badge badge-default">Skip</span>,
  error: <span className="badge badge-danger">Error</span>
};

const FIELD_LABELS = {
  full_name: 'Full name', first_name: 'First name', middle_name: 'Middle name', last_name: 'Last name',
  address: 'Address', phone: 'Phone', email: 'Email', household_id: 'Household', proxy_name: 'Proxy', status: 'Status'
};

// Two steps: upload → preview (nothing saved) → confirm import.
export default function ImportMembersModal({ isOpen, onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
  }

  function close() {
    reset();
    onClose();
  }

  async function handlePreview(selected) {
    setFile(selected);
    setPreview(null);
    setResult(null);
    setError(null);
    if (!selected) return;
    setBusy(true);
    try {
      setPreview(await api.importMembers(selected, { dryRun: true }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleImport() {
    setBusy(true);
    setError(null);
    try {
      const r = await api.importMembers(file);
      setResult(r);
      setPreview(null);
      onImported?.(r);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const rows = preview?.rows || [];
  const shown = [...rows.filter((r) => r.action === 'error'), ...rows.filter((r) => r.action !== 'error')].slice(0, 200);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import members"
      onClick={(e) => { if (e.target === e.currentTarget && !busy) close(); }}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
    >
      <div className="card card-elevated" style={{ width: '100%', maxWidth: 860, maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Import members</h2>
          <button className="btn-ghost" onClick={close} disabled={busy} aria-label="Close">✕</button>
        </div>

        {!result && (
          <>
            <p style={{ fontSize: 14, color: 'var(--ivgva-muted)' }}>
              Upload your member list as <b>CSV</b> or <b>Excel</b>. Only a name column is required; address, phone, email,
              household, proxy and status are picked up when present. Members who already exist (same name and address) are skipped,
              and every new member gets a QR pass automatically.
            </p>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="file"
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                onChange={(e) => handlePreview(e.target.files?.[0] || null)}
                disabled={busy}
              />
              <button type="button" className="btn-ghost" onClick={() => api.downloadImportTemplate().catch((e) => setError(e.message))}>
                Download template
              </button>
            </div>
          </>
        )}

        {busy && <p style={{ fontSize: 14 }}>Working…</p>}
        {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}

        {preview && (
          <div style={{ marginTop: 16 }}>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 14, marginBottom: 8 }}>
              <span><b>{preview.create}</b> new</span>
              <span><b>{preview.skip}</b> skipped</span>
              <span style={{ color: preview.errors ? 'var(--ivgva-red)' : undefined }}><b>{preview.errors}</b> with errors</span>
            </div>
            <p style={{ fontSize: 12, color: 'var(--ivgva-muted)', margin: '0 0 8px' }}>
              Columns used: {Object.entries(preview.columns.detected).map(([f, col]) => `${FIELD_LABELS[f] || f} ← “${col}”`).join(', ')}
            </p>
            <div className="table-wrapper" style={{ maxHeight: 360, overflow: 'auto' }}>
              <table className="table">
                <thead>
                  <tr><th>Row</th><th></th><th>Name</th><th>Address</th><th>Phone</th><th>Email</th><th>Note</th></tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.row}>
                      <td>{r.row}</td>
                      <td>{ACTION_BADGE[r.action]}</td>
                      <td>{r.fullName || '—'}</td>
                      <td>{r.address || '—'}</td>
                      <td>{r.phone || '—'}</td>
                      <td>{r.email || '—'}</td>
                      <td style={{ fontSize: 12 }}>{r.reason || (r.status === 'inactive' ? 'Inactive' : '')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > shown.length && <p style={{ fontSize: 12, color: 'var(--ivgva-muted)' }}>Showing {shown.length} of {rows.length} rows.</p>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
              <button className="btn-outline" onClick={reset} disabled={busy}>Choose another file</button>
              <button className="btn" onClick={handleImport} disabled={busy || preview.create === 0}>
                Import {preview.create} member{preview.create === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        )}

        {result && (
          <div style={{ marginTop: 12 }}>
            <p style={{ fontSize: 15 }}>
              <b>{result.created}</b> member{result.created === 1 ? '' : 's'} imported
              {result.skip ? `, ${result.skip} skipped` : ''}{result.errors ? `, ${result.errors} row(s) with errors not imported` : ''}.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn-outline" onClick={reset}>Import another file</button>
              <button className="btn" onClick={close}>Done</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
