import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useDraft } from '../hooks/useDraft.js';
import DraftNotice from '../components/DraftNotice.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import PaginationBar from '../components/PaginationBar.jsx';
import {
  filterSessionsByQuery,
  statusBadgeInfo,
  isPastSession,
  groupSessions
} from '../utils/sessionList.js';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal.jsx';
import NewSessionModal from '../components/NewSessionModal.jsx';

const SUCCESS = '#0A9D23';
const MUTED = '#B3A68F';
const PAGE_SIZE = 10;

const Icon = {
  Sessions: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M3 9h18M8 2v4M16 2v4" strokeLinecap="round" />
    </svg>
  ),
  Play: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <path d="M5 4l14 8-14 8z" strokeLinejoin="round" />
    </svg>
  ),
  Edit: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Trash: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Close: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  )
};

function toLocalInputValue(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const SECTION_HEADER_STYLE = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: 1.5,
  textTransform: 'uppercase',
  color: 'var(--ivgva-purple)',
  margin: 0
};

const SECTION_STYLE = {
  background: 'var(--ivgva-panel-muted)',
  border: '1px solid var(--ivgva-border)',
  borderRadius: 'var(--ivgva-radius-md)',
  padding: 16,
  display: 'grid',
  gap: 14
};

const LABEL_STYLE = { fontSize: 13, fontWeight: 600 };

function EditSessionModal({ session, onClose, onSaved }) {
  const [initial] = useState(() => ({
    name: session.name,
    description: session.description || '',
    location: session.location || '',
    scheduledStart: toLocalInputValue(session.scheduled_start),
    timeInStart: session.time_in_start || '',
    timeInEnd: session.time_in_end || '',
    timeOutStart: session.time_out_start || '',
    timeOutEnd: session.time_out_end || '',
    latePenaltyAmount: session.late_penalty_amount != null ? String(session.late_penalty_amount) : '',
    absentPenaltyAmount: session.absent_penalty_amount != null ? String(session.absent_penalty_amount) : ''
  }));
  const [form, setForm] = useState(initial);
  const draft = useDraft(`event-edit-${session.id}`, form, setForm, { baseline: initial });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        description: form.description || null,
        location: form.location || null,
        scheduledStart: form.scheduledStart,
        timeInStart: form.timeInStart,
        timeInEnd: form.timeInEnd,
        timeOutStart: form.timeOutStart,
        timeOutEnd: form.timeOutEnd,
        latePenaltyAmount: form.latePenaltyAmount === '' ? null : Number(form.latePenaltyAmount),
        absentPenaltyAmount: form.absentPenaltyAmount === '' ? null : Number(form.absentPenaltyAmount)
      };
      await api.updateSession(session.id, payload);
      await draft.clear();
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'var(--ivgva-panel)',
          color: 'var(--ivgva-navy)',
          borderRadius: 'var(--ivgva-radius-lg)',
          width: 560,
          maxWidth: '90vw',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: 24,
          border: '1px solid var(--ivgva-border)',
          boxShadow: 'var(--ivgva-shadow-elevated)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h3 style={{ margin: 0, fontSize: 20 }}>Edit Event</h3>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onClick={onClose}
          >
            <Icon.Close />
          </button>
        </div>

        {error && (
          <p
            style={{
              color: 'var(--ivgva-red)',
              fontSize: 13,
              marginBottom: 24
            }}
          >
            {error}
          </p>
        )}

        <DraftNotice restoredAt={draft.restoredAt} onDiscard={() => { draft.clear(); setForm(initial); }} />
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
          <section style={SECTION_STYLE}>
            <h4 style={SECTION_HEADER_STYLE}>Details</h4>

            <div>
              <label style={LABEL_STYLE}>Event name</label>
              <input
                className="input"
                style={{ marginTop: 8, width: '100%' }}
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
                required
              />
            </div>

            <div>
              <label style={LABEL_STYLE}>Description (optional)</label>
              <textarea
                className="input"
                rows={3}
                style={{ marginTop: 8, width: '100%' }}
                value={form.description}
                onChange={(e) => set('description', e.target.value)}
              />
            </div>

            <div>
              <label style={LABEL_STYLE}>Location (optional)</label>
              <input
                className="input"
                style={{ marginTop: 8, width: '100%' }}
                value={form.location}
                onChange={(e) => set('location', e.target.value)}
                placeholder="e.g. Community Hall"
              />
            </div>
          </section>

          <section style={SECTION_STYLE}>
            <h4 style={SECTION_HEADER_STYLE}>Schedule</h4>

            <div>
              <label style={LABEL_STYLE}>Scheduled to start</label>
              <input
                className="input"
                type="datetime-local"
                style={{ marginTop: 8, width: '100%' }}
                value={form.scheduledStart}
                onChange={(e) => set('scheduledStart', e.target.value)}
                required
              />
            </div>

            <div>
              <label style={LABEL_STYLE}>Time In</label>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input
                  className="input"
                  type="time"
                  style={{ flex: 1 }}
                  value={form.timeInStart}
                  onChange={(e) => set('timeInStart', e.target.value)}
                  required
                />
                <input
                  className="input"
                  type="time"
                  style={{ flex: 1 }}
                  value={form.timeInEnd}
                  onChange={(e) => set('timeInEnd', e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label style={LABEL_STYLE}>Time Out</label>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input
                  className="input"
                  type="time"
                  style={{ flex: 1 }}
                  value={form.timeOutStart}
                  onChange={(e) => set('timeOutStart', e.target.value)}
                  required
                />
                <input
                  className="input"
                  type="time"
                  style={{ flex: 1 }}
                  value={form.timeOutEnd}
                  onChange={(e) => set('timeOutEnd', e.target.value)}
                  required
                />
              </div>
            </div>
          </section>

          <section style={SECTION_STYLE}>
            <h4 style={SECTION_HEADER_STYLE}>Penalties</h4>

            <div>
              <label style={LABEL_STYLE}>Late penalty</label>
              <input
                className="input"
                type="number"
                min={0}
                style={{ marginTop: 8, width: '100%' }}
                value={form.latePenaltyAmount}
                onChange={(e) => set('latePenaltyAmount', e.target.value)}
                placeholder="e.g. 50"
              />
            </div>

            <div>
              <label style={LABEL_STYLE}>Absent penalty</label>
              <input
                className="input"
                type="number"
                min={0}
                style={{ marginTop: 8, width: '100%' }}
                value={form.absentPenaltyAmount}
                onChange={(e) => set('absentPenaltyAmount', e.target.value)}
                placeholder="e.g. 150"
              />
            </div>

            {(form.latePenaltyAmount !== '' || form.absentPenaltyAmount !== '') && (
              <p
                style={{
                  fontSize: 12,
                  color: 'var(--ivgva-muted)',
                  margin: 0
                }}
              >
                Set these once here — on the Penalties page, picking this event for a Late or Absent penalty will auto-fill the amount, so you won't have to type it in for every member.
              </p>
            )}
          </section>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button
              className="btn-outline"
              type="button"
              onClick={onClose}
              style={{ flex: 1 }}
            >
              Cancel
            </button>
            <button
              className="btn"
              type="submit"
              disabled={saving}
              style={{ flex: 1 }}
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SessionTable({ sessions, isAdmin, canRun, onEdit, onDelete, onArchive, deletingId }) {
  return (
    <div className="table-wrapper">
      <table className="table">
        <thead>
          <tr>
            <th>Event</th>
            <th>Schedule</th>
            <th>Status</th>
            <th>Late Fee</th>
            <th>Absent Fee</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((s) => {
            const badge = statusBadgeInfo(s);
            const flatClass =
              s.status === 'open'
                ? 'badge-flat badge-flat-success'
                : s.status === 'upcoming'
                  ? 'badge-flat badge-flat-info'
                  : 'badge-flat badge-flat-default';
            return (
              <tr key={s.id}>
                <td>
                  <strong>{s.name}</strong>
                  {s.description && <p style={{ margin: '2px 0 0', fontSize: 13, color: MUTED }}>{s.description}</p>}
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {s.scheduled_start ? new Date(s.scheduled_start).toLocaleString() : '—'}
                </td>
                <td>
                  <span className={flatClass}>{badge.label}</span>
                </td>
                <td>
                  {s.late_penalty_amount != null ? `₱${s.late_penalty_amount}` : '—'}
                </td>
                <td>
                  {s.absent_penalty_amount != null ? `₱${s.absent_penalty_amount}` : '—'}
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'nowrap' }}>
                    {s.status === 'open' && (
                      <Link to={`/sessions/${s.id}/live`} className="btn" style={{
                        textDecoration: 'none', padding: '0.2em 0.7em', fontSize: '0.857em',
                        background: SUCCESS, display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0
                      }}>
                        <Icon.Play />
                        Live
                      </Link>
                    )}
                    {canRun && s.status !== 'open' && s.status !== 'closed' && (
                      <Link to={`/sessions/${s.id}/manage`} className="btn-outline" style={{
                        textDecoration: 'none', padding: '0.2em 0.7em', fontSize: '0.857em', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0
                      }} title="Open this event for check-in">
                        <Icon.Play />
                        Open
                      </Link>
                    )}
                    {isAdmin && s.status === 'closed' && (
                      <button className="btn-outline" style={{ padding: '0.2em 0.7em', fontSize: '0.857em', flexShrink: 0 }} onClick={() => onArchive(s)} title="Move to the Archive">
                        Archive
                      </button>
                    )}
                    {isAdmin && (
                      <>
                        <button className="btn-outline" style={{ padding: '0.2em 0.7em', fontSize: '0.857em', flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => onEdit(s)}>
                          <Icon.Edit />
                          Edit
                        </button>
                        <button
                          className="btn-outline"
                          style={{ padding: '0.2em 0.7em', fontSize: '0.857em', flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--ivgva-red)', borderColor: 'var(--ivgva-red)' }}
                          onClick={() => onDelete(s)}
                          disabled={deletingId === s.id}
                        >
                          <Icon.Trash />
                          {deletingId === s.id ? 'Deleting…' : 'Delete'}
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
          {sessions.length === 0 && (
            <tr><td colSpan={6} className="table-empty">No events found.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function SessionManageList() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const canRun = isAdmin || user?.role === 'secretary';
  const [sessions, setSessions] = useState([]);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [editingSession, setEditingSession] = useState(null);
  const [deletingSession, setDeletingSession] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [newSessionOpen, setNewSessionOpen] = useState(false);

  async function load() {
    try {
      const { sessions } = await api.listSessions();
      setSessions(sessions);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  const filteredSessions = filterSessionsByQuery(sessions, query);
  const allSorted = [...filteredSessions].sort((a, b) => {
    const dateOrder = new Date(b.scheduled_start) - new Date(a.scheduled_start);
    if (isPastSession(a) !== isPastSession(b)) return isPastSession(a) ? 1 : -1;
    return dateOrder;
  });

  const totalPages = Math.max(1, Math.ceil(allSorted.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const visibleSessions = allSorted.slice(startIndex, startIndex + PAGE_SIZE);

  const { open, upcoming, past } = groupSessions(filteredSessions);

  async function handleArchive(session) {
    if (!window.confirm(`Move "${session.name}" to the Archive? You can restore it from the Archive page.`)) return;
    setError(null);
    setNotice(null);
    try {
      await api.archiveSession(session.id);
      setNotice(`"${session.name}" was archived.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  function handleDelete(session) {
    setDeletingSession(session);
  }

  async function handleDeleteConfirmed() {
    if (!deletingSession) return;
    setDeletingId(deletingSession.id);
    setError(null);
    try {
      await api.deleteSession(deletingSession.id);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
      setDeletingSession(null);
    }
  }

  return (
    <div style={{ padding: '24px 32px 64px', maxWidth: 1200, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <h1 style={{ margin: 0 }}>Event Management</h1>
          <input
            className="input"
            placeholder="Search events…"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setCurrentPage(1); }}
            style={{ maxWidth: 320 }}
          />
          <span style={{ fontSize: 13, color: MUTED }}>{filteredSessions.length} event(s)</span>
        </div>
        {isAdmin && (
          <>
            <button className="btn" onClick={() => setNewSessionOpen(true)} style={{ textDecoration: 'none' }}>
              + New Event
            </button>
            <NewSessionModal isOpen={newSessionOpen} onClose={() => setNewSessionOpen(false)} />
          </>
        )}
      </div>

      {error && <p style={{ color: 'var(--ivgva-danger)' }}>{error}</p>}
      {notice && <p style={{ color: 'var(--ivgva-success)' }}>{notice}</p>}

      <SessionTable
        sessions={visibleSessions}
        isAdmin={isAdmin}
        canRun={canRun}
        onEdit={setEditingSession}
        onDelete={handleDelete}
        onArchive={handleArchive}
        deletingId={deletingId}
      />

      <PaginationBar currentPage={safePage} totalPages={totalPages} onPageChange={setCurrentPage} />

      {editingSession && (
        <EditSessionModal
          session={editingSession}
          onClose={() => setEditingSession(null)}
          onSaved={load}
        />
      )}

      <DeleteConfirmationModal
        isOpen={Boolean(deletingSession)}
        onClose={() => setDeletingSession(null)}
        onConfirm={handleDeleteConfirmed}
        title="Delete Event"
        message={`Permanently delete "${deletingSession?.name}"? This will also remove its attendance, penalties, and payments. This cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
      />
    </div>
  );
}
