import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client.js';

const OVERLAY_STYLE = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0, 0, 0, 0.5)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 100
};

const MODAL_STYLE = {
  background: 'var(--ivgva-panel)',
  color: 'var(--ivgva-navy)',
  borderRadius: 'var(--ivgva-radius-lg)',
  padding: 24,
  border: '1px solid var(--ivgva-border)',
  boxShadow: 'var(--ivgva-shadow-elevated)',
  display: 'flex',
  flexDirection: 'column'
};

const CLOSE_BTN_STYLE = {
  padding: 6,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'transparent',
  border: '1px solid var(--ivgva-border)',
  borderRadius: 'var(--ivgva-radius-md)',
  color: 'var(--ivgva-navy)',
  cursor: 'pointer'
};

const DANGER_BTN_STYLE = {
  flex: 1,
  background: 'var(--ivgva-magenta)',
  color: '#fff',
  border: '1px solid var(--ivgva-magenta)',
  borderRadius: 'var(--ivgva-radius-md)',
  padding: '10px 18px',
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'var(--font-display)'
};

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" style={{ margin: 0 }}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" style={{ margin: 0 }}>
      <path d="M12 3L2 21h20L12 3z" strokeLinejoin="round" />
      <line x1="12" y1="10" x2="12" y2="15" strokeLinecap="round" />
      <line x1="12" y1="18" x2="12.01" y2="18" strokeLinecap="round" />
    </svg>
  );
}

export default function ManagePurposesModal({ isOpen, onClose }) {
  const [view, setView] = useState('list');
  const [purposes, setPurposes] = useState([]);
  const [editingPurpose, setEditingPurpose] = useState(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadPurposes = useCallback(async () => {
    try {
      const { purposes: data } = await api.listPurposes();
      setPurposes(data || []);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadPurposes();
      setView('list');
      setEditingPurpose(null);
      setError(null);
    }
  }, [isOpen, loadPurposes]);

  if (!isOpen) return null;

  function switchView(v) {
    setView(v);
    setError(null);
  }

  function openAdd() {
    setName('');
    setAmount('');
    setDescription('');
    setEditingPurpose(null);
    switchView('add');
  }

  function openEdit(purpose) {
    setName(purpose.name);
    setAmount(String(purpose.amount));
    setDescription(purpose.description || '');
    setEditingPurpose(purpose);
    switchView('edit');
  }

  function openDelete(purpose) {
    setEditingPurpose(purpose);
    switchView('delete');
  }

  async function handleCreate(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.createPurpose({ name, amount: Number(amount), description: description || undefined });
      await loadPurposes();
      switchView('list');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdate(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.updatePurpose(editingPurpose.id, { name, amount: Number(amount), description: description || undefined });
      await loadPurposes();
      switchView('list');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setError(null);
    setBusy(true);
    try {
      await api.deletePurpose(editingPurpose.id);
      await loadPurposes();
      switchView('list');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // ─── View ①: Purpose List ───
  if (view === 'list') {
    return (
      <div style={OVERLAY_STYLE} onClick={onClose}>
        <div style={{ ...MODAL_STYLE, width: 580, maxWidth: '92vw', maxHeight: '80vh' }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 18, margin: 0 }}>Manage Purposes</h3>
             
            </div>
            <button style={CLOSE_BTN_STYLE} onClick={onClose}><CloseIcon /></button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexShrink: 0 }}>
            <span style={{ fontSize: 13, color: 'var(--ivgva-muted)' }}>{purposes.length} purpose(s)</span>
            <button className="btn" onClick={openAdd} style={{ fontSize: 13, padding: '7px 14px' }}>+ Add Purpose</button>
          </div>

          <div style={{ overflowY: 'auto', flex: 1 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {purposes.map((p) => (
                <div key={p.id} style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  borderRadius: 'var(--ivgva-radius-md)',
                  border: '1px solid var(--ivgva-border)',
                  background: 'var(--ivgva-panel-muted)',
                  transition: 'border-color 0.15s'
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</div>
                    <div style={{ fontSize: 13, color: 'var(--ivgva-muted)', marginTop: 2 }}>
                      ₱{Number(p.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}{p.description ? ` — ${p.description}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0, marginLeft: 12 }}>
                    <button className="btn-sm" onClick={() => openEdit(p)}>Edit</button>
                    <button className="btn-danger-sm" onClick={() => openDelete(p)}>Delete</button>
                  </div>
                </div>
              ))}
              {purposes.length === 0 && (
                <p style={{ textAlign: 'center', color: 'var(--ivgva-muted)', fontSize: 13, padding: '20px 0' }}>No purposes yet.</p>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--ivgva-border)' }}>
            <button className="btn-outline" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    );
  }

  // ─── View ②: Add Purpose ───
  if (view === 'add') {
    return (
      <div style={OVERLAY_STYLE} onClick={onClose}>
        <div style={{ ...MODAL_STYLE, width: 420, maxWidth: '90vw' }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 18, margin: 0 }}>Add Purpose</h3>
              <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', margin: '4px 0 0' }}>Create a reusable fund or event purpose with a default amount.</p>
            </div>
            <button style={CLOSE_BTN_STYLE} onClick={() => switchView('list')}><CloseIcon /></button>
          </div>

          <form onSubmit={handleCreate}>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 600, display: 'inline-block', marginBottom: 4 }}>Purpose Name *</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Christmas Party, Repairs Fund" required />
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 600, display: 'inline-block', marginBottom: 4 }}>Amount *</label>
              <input className="input" type="number" min={0.01} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 500" required />
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 600, display: 'inline-block', marginBottom: 4 }}>Description (optional)</label>
              <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short description of this purpose" />
            </div>

            {error && <p style={{ color: 'var(--ivgva-danger)', fontSize: 13, marginTop: -8 }}>{error}</p>}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20 }}>
              <button className="btn-outline" type="button" onClick={() => switchView('list')} style={{ flex: 1 }}>Cancel</button>
              <button className="btn" type="submit" disabled={busy} style={{ flex: 1 }}>{busy ? 'Saving…' : 'Create Purpose'}</button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ─── View ③: Edit Purpose ───
  if (view === 'edit') {
    return (
      <div style={OVERLAY_STYLE} onClick={onClose}>
        <div style={{ ...MODAL_STYLE, width: 420, maxWidth: '90vw' }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 18, margin: 0 }}>Edit Purpose</h3>
            <button style={CLOSE_BTN_STYLE} onClick={() => switchView('list')}><CloseIcon /></button>
          </div>

          <form onSubmit={handleUpdate}>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 600, display: 'inline-block', marginBottom: 4 }}>Purpose Name *</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Christmas Party, Repairs Fund" required />
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 600, display: 'inline-block', marginBottom: 4 }}>Amount *</label>
              <input className="input" type="number" min={0.01} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 600, display: 'inline-block', marginBottom: 4 }}>Description (optional)</label>
              <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short description" />
            </div>

            {error && <p style={{ color: 'var(--ivgva-danger)', fontSize: 13, marginTop: -8 }}>{error}</p>}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20 }}>
              <button className="btn-outline" type="button" onClick={() => switchView('list')} style={{ flex: 1 }}>Cancel</button>
              <button className="btn" type="submit" disabled={busy} style={{ flex: 1 }}>{busy ? 'Saving…' : 'Save Changes'}</button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ─── View ④: Delete Confirmation ───
  if (view === 'delete') {
    return (
      <div style={OVERLAY_STYLE} onClick={onClose}>
        <div style={{ ...MODAL_STYLE, width: 420, maxWidth: '90vw' }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                width: 34, height: 34, borderRadius: '50%',
                background: 'var(--ivgva-magenta-focus)', color: 'var(--ivgva-magenta)', flexShrink: 0
              }}>
                <WarningIcon />
              </span>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 18, margin: 0 }}>Delete Purpose</h3>
            </div>
            <button style={CLOSE_BTN_STYLE} onClick={() => switchView('list')}><CloseIcon /></button>
          </div>

          <p style={{ fontSize: 14, color: 'var(--ivgva-muted)', marginBottom: 24, lineHeight: 1.5 }}>
            Delete "<strong style={{ color: 'var(--ivgva-navy)' }}>{editingPurpose?.name}</strong>"? This action cannot be undone. Existing contributions referencing this purpose will be preserved.
          </p>

          {error && <p style={{ fontSize: 13, color: 'var(--ivgva-danger)', marginBottom: 16, marginTop: -16 }}>{error}</p>}

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button className="btn-outline" style={{ flex: 1 }} onClick={() => switchView('list')} disabled={busy}>Cancel</button>
            <button
              style={{ ...DANGER_BTN_STYLE, opacity: busy ? 0.7 : 1, cursor: busy ? 'not-allowed' : 'pointer' }}
              onClick={handleDelete}
              disabled={busy}
            >
              {busy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
