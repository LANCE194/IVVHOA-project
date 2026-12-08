import React, { useEffect, useState } from 'react';
import { api, BASE_URL } from '../api/client.js';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal.jsx';

/* ---------- Backup: Export / Import ----------
   Export downloads the live database file directly. Import restores from
   a previously exported file — after a successful import the backend
   process needs to reopen the database, so this triggers an automatic
   Electron backend restart when available, or asks for a manual app
   restart otherwise (e.g. running as a plain web deployment). */
function BackupCard() {
  const fileInputRef = React.useRef(null);
  const [exportState, setExportState] = useState('idle'); // idle | loading | error
  const [exportError, setExportError] = useState('');
  const [importState, setImportState] = useState('idle'); // idle | loading | error
  const [importError, setImportError] = useState('');
  const [pendingFile, setPendingFile] = useState(null);

  async function handleExportClick() {
    setExportState('loading');
    setExportError('');
    try {
      await api.exportBackup();
      setExportState('idle');
    } catch (e) {
      setExportState('error');
      setExportError(e.message || 'Could not export backup.');
    }
  }

  function handleImportButtonClick() {
    fileInputRef.current?.click();
  }

  async function handleFileSelected(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const restorable = /\.xlsx$/i.test(file.name);
    if (!restorable) {
      setImportState('error');
      setImportError(`"${file.name}" isn't a valid backup file — restore needs the .xlsx file from "Export Backup".`);
      return;
    }

    setPendingFile(file);
  }

  async function handleImportConfirm() {
    if (!pendingFile) return;
    setPendingFile(null);
    setImportState('loading');
    setImportError('');
    try {
      await api.importBackup(pendingFile);

      if (window.electronAPI?.restartBackend) {
        setImportState('restarting');
        await window.electronAPI.restartBackend();
        setTimeout(() => window.location.reload(), 1500);
      } else {
        setImportState('done');
      }
    } catch (e) {
      setImportState('error');
      setImportError(e.message || 'Could not import backup.');
    } finally {
      setPendingFile(null);
    }
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>Backup — Export / Import</h3>
      <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', marginTop: -8 }}>
        Export saves the full database as a single .xlsx file you can store anywhere. Import restores from a
        previously exported .xlsx file — a safety copy of your current data is made automatically first.
      </p>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn" onClick={handleExportClick} disabled={exportState === 'loading'} style={{ minWidth: 160 }}>
          {exportState === 'loading' ? 'Exporting…' : 'Export Backup'}
        </button>

        <button
          className="btn-outline"
          onClick={handleImportButtonClick}
          disabled={importState === 'loading' || importState === 'restarting'}
          style={{ minWidth: 160 }}
        >
          {importState === 'loading' ? 'Uploading…'
            : importState === 'restarting' ? 'Restarting app…'
            : 'Import Backup'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx"
          onChange={handleFileSelected}
          style={{ display: 'none' }}
        />
      </div>

      <DeleteConfirmationModal
        isOpen={pendingFile !== null}
        onClose={() => setPendingFile(null)}
        onConfirm={handleImportConfirm}
        title="Restore Database"
        message={pendingFile ? `Restore the database from "${pendingFile.name}"? Your current data will be safety-backed-up first, but everything since that backup was made will be replaced. This cannot be undone.` : ''}
        confirmText="Restore"
        cancelText="Cancel"
      />

      {exportState === 'error' && (
        <p style={{ fontSize: 12, color: 'var(--ivgva-danger)', margin: '10px 0 0' }}>{exportError}</p>
      )}
      {importState === 'error' && (
        <p style={{ fontSize: 12, color: 'var(--ivgva-danger)', margin: '10px 0 0' }}>{importError}</p>
      )}
      {importState === 'done' && (
        <p style={{ fontSize: 12, color: 'var(--ivgva-success)', margin: '10px 0 0' }}>
          Backup imported. Please close and reopen the app for the restored data to load.
        </p>
      )}
    </div>
  );
}

export default function Archive() {
  const [archives, setArchives] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [restoringId, setRestoringId] = useState(null);

  async function load() {
    try {
      const { archives } = await api.listArchives();
      setArchives(archives);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleRestore(sessionId) {
    setRestoringId(sessionId);
  }

  async function handleRestoreConfirm() {
    if (!restoringId) return;
    const sid = restoringId;
    setRestoringId(null);
    try {
      await api.restoreSession(sid);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeletePermanently(archiveId) {
    setDeletingId(archiveId);
    setError(null);
    try {
      await api.deleteArchive(archiveId);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleAutoArchive() {
    setBusy(true);
    try {
      const res = await fetch(`${BASE_URL}/archive/run-auto`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('ivgva_token')}` }
      });
      const data = await res.json();
      alert(`Auto-archive complete. ${data.archivedCount} event(s) archived.`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>Archive</h1>
        <button className="btn-outline" onClick={handleAutoArchive} disabled={busy}>
          {busy ? 'Running…' : 'Run Auto-Archive'}
        </button>
      </div>

      {error && <p style={{ color: 'var(--ivgva-red)' }}>{error}</p>}

      <BackupCard />

      <div className="card" style={{ padding: 0 }}>
        {archives.map((a) => (
          <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', borderBottom: '1px solid var(--ivgva-border)' }}>
            <div>
              <strong>{a.session_name}</strong>
              <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--ivgva-muted)' }}>
                Event date: {new Date(a.scheduled_start).toLocaleDateString()} · Archived: {new Date(a.archived_at).toLocaleString()} · Reason: {a.reason}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <button className="btn-outline" style={{ padding: '0.3em 0.85em', fontSize: '0.857em' }} onClick={() => handleRestore(a.session_id)}>
                Restore
              </button>
              <DeleteConfirmationModal
                isOpen={restoringId === a.session_id}
                onClose={() => setRestoringId(null)}
                onConfirm={handleRestoreConfirm}
                title="Restore Event"
                message="Restore this event to the active dashboard?"
                confirmText="Restore"
                cancelText="Cancel"
              />
              <DeleteConfirmationModal
                isOpen={deletingId === a.id}
                onClose={() => setDeletingId(null)}
                onConfirm={() => handleDeletePermanently(a.id)}
                title="Delete Archived Event"
                message="Permanently delete this archived event? This cannot be undone and all associated attendance records will be lost."
              />
              {deletingId === a.id && (
                <button className="btn-outline" style={{ padding: '0.3em 0.85em', fontSize: '0.857em', color: 'var(--ivgva-red)', borderColor: 'var(--ivgva-red)' }} disabled>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" style={{ margin: 0 }}>
                    <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  Deleting…
                </button>
              )}
              {deletingId !== a.id && (
                <button
                  className="btn-outline"
                  style={{ padding: '0.3em 0.85em', fontSize: '0.857em', color: 'var(--ivgva-red)', borderColor: 'var(--ivgva-red)' }}
                  onClick={() => setDeletingId(a.id)}
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
        {archives.length === 0 && <p style={{ padding: 16, color: 'var(--ivgva-muted)' }}>No archived events.</p>}
      </div>
    </div>
  );
}