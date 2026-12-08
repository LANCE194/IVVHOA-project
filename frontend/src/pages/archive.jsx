import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal.jsx';

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Archive() {
  const [files, setFiles] = useState([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [filesError, setFilesError] = useState('');
  const [uploadState, setUploadState] = useState('idle');
  const [uploadError, setUploadError] = useState('');
  const [deletingFileId, setDeletingFileId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const fileInputRef = useRef(null);

  async function loadFiles() {
    setFilesLoading(true);
    setFilesError('');
    try {
      const { files: f } = await api.listArchiveFiles();
      setFiles(f);
    } catch (err) {
      setFilesError(err.message);
    } finally {
      setFilesLoading(false);
    }
  }

  useEffect(() => { loadFiles(); }, []);

  function handleImportClick() {
    fileInputRef.current?.click();
  }

  async function handleFileSelected(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowed = /\.(csv|pdf|xls|xlsx|doc|docx)$/i;
    if (!allowed.test(file.name)) {
      setUploadState('error');
      setUploadError('Unsupported file type. Allowed: csv, pdf, xls, xlsx, doc, docx.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setUploadState('error');
      setUploadError('File too large. Maximum size: 25 MB.');
      return;
    }

    setUploadState('loading');
    setUploadError('');
    try {
      await api.uploadArchiveFile(file);
      setUploadState('idle');
      await loadFiles();
    } catch (err) {
      setUploadState('error');
      setUploadError(err.message || 'Upload failed.');
    }
  }

  async function handleDownload(file) {
    if (!file || downloadingId === file.id) return;
    setDownloadingId(file.id);
    setFilesError('');
    try {
      await api.downloadArchiveFile(file.id, file.original_name);
    } catch (err) {
      setFilesError(err.message || `Could not download "${file.original_name}".`);
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDeleteFile(fileId) {
    setDeletingFileId(fileId);
  }

  async function handleDeleteFileConfirm() {
    if (!deletingFileId) return;
    const fid = deletingFileId;
    setDeletingFileId(null);
    try {
      await api.deleteArchiveFile(fid);
      await loadFiles();
    } catch (err) {
      setFilesError(err.message);
    }
  }

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>Archive</h1>
        <button className="btn" onClick={handleImportClick} disabled={uploadState === 'loading'} style={{ minWidth: 140 }}>
          {uploadState === 'loading' ? 'Uploading…' : 'Import File'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.pdf,.xls,.xlsx,.doc,.docx"
          onChange={handleFileSelected}
          style={{ display: 'none' }}
        />
      </div>

      <h3 style={{ marginBottom: 8 }}>Archived Reports</h3>
      <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', marginTop: -8 }}>
        Every Reports download (Attendance, Penalties, Contributions, Combined — csv, pdf, excel, word) is automatically saved here with Download and Delete. Old files can also be imported manually for safekeeping.
      </p>

      {filesError && <p style={{ fontSize: 12, color: 'var(--ivgva-danger)' }}>{filesError}</p>}
      {uploadError && <p style={{ fontSize: 12, color: 'var(--ivgva-danger)', margin: '0 0 10px' }}>{uploadError}</p>}

      <div className="card" style={{ padding: 0 }}>
        {files.map((f) => (
          <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', borderBottom: '1px solid var(--ivgva-border)' }}>
            <div style={{ overflow: 'hidden' }}>
              <span style={{ fontSize: 16, marginRight: 8 }}>
                {/\.pdf$/i.test(f.original_name) ? '📕' : /\.(csv|xls|xlsx)$/i.test(f.original_name) ? '📊' : '📄'}
              </span>
              <span style={{ fontWeight: 600 }}>{f.original_name}</span>
              <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--ivgva-muted)' }}>
                {formatSize(f.size)} · Uploaded: {new Date(f.uploaded_at).toLocaleString()}
              </span>
              {f.label && (
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ivgva-muted)' }}>{f.label}</p>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <button
                className="btn-outline"
                style={{ padding: '0.3em 0.85em', fontSize: '0.857em' }}
                disabled={downloadingId === f.id}
                onClick={() => handleDownload(f)}
              >
                {downloadingId === f.id ? 'Downloading…' : 'Download'}
              </button>
              <DeleteConfirmationModal
                isOpen={deletingFileId === f.id}
                onClose={() => setDeletingFileId(null)}
                onConfirm={handleDeleteFileConfirm}
                title="Delete Archived Report"
                message={`Permanently delete "${f.original_name}"? This cannot be undone.`}
              />
              <button
                className="btn-outline"
                style={{ padding: '0.3em 0.85em', fontSize: '0.857em', color: 'var(--ivgva-red)', borderColor: 'var(--ivgva-red)' }}
                onClick={() => handleDeleteFile(f.id)}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
        {files.length === 0 && !filesLoading && (
          <p style={{ padding: 16, color: 'var(--ivgva-muted)' }}>No imported files.</p>
        )}
        {filesLoading && <p style={{ padding: 16, color: 'var(--ivgva-muted)' }}>Loading…</p>}
      </div>
    </div>
  );
}
