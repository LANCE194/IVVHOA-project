import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { queueScan, pendingScans, flushScans } from '../utils/offlineScans.js';
import SessionHeader from '../components/SessionHeader.jsx';
import QRScanner from '../components/QRScanner.jsx';
import AttendanceRow from '../components/AttendanceRow.jsx';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal.jsx';

const STATUS_OPTIONS = ['present', 'late', 'absent'];

function toLocalInputValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Simple inline modal for manually correcting a scanned record (wrong time,
// missed scan, etc.) — kept in this file rather than a separate component
// since it's only used here.
function EditRecordModal({ record, onClose, onSave }) {
  const [status, setStatus] = useState(record.status || 'present');
  const [checkInAt, setCheckInAt] = useState(toLocalInputValue(record.check_in_at));
  const [checkOutAt, setCheckOutAt] = useState(toLocalInputValue(record.check_out_at));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      await onSave(record.id, {
        status,
        checkInAt: checkInAt ? new Date(checkInAt).toISOString() : null,
        checkOutAt: checkOutAt ? new Date(checkOutAt).toISOString() : null
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50
    }}>
      <div className="card" style={{ width: 360 }}>
        <h3 style={{ marginTop: 0 }}>Edit Record — {record.full_name}</h3>

        <label style={{ fontSize: 13, fontWeight: 600 }}>Status</label>
        <select
          className="input"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          style={{
            margin: '6px 0 12px',
            width: '100%',
            colorScheme: 'dark',
            backgroundColor: 'var(--ivgva-card, #241b13)',
            color: 'var(--ivgva-text, #f1e7d8)'
          }}
        >
          {STATUS_OPTIONS.map((s) => (
            <option
              key={s}
              value={s}
              style={{ backgroundColor: 'var(--ivgva-card, #241b13)', color: 'var(--ivgva-text, #f1e7d8)' }}
            >
              {s}
            </option>
          ))}
        </select>

        <label style={{ fontSize: 13, fontWeight: 600 }}>Check In</label>
        <input className="input" type="datetime-local" value={checkInAt} onChange={(e) => setCheckInAt(e.target.value)} style={{ margin: '6px 0 12px', width: '100%' }} />

        <label style={{ fontSize: 13, fontWeight: 600 }}>Check Out</label>
        <input className="input" type="datetime-local" value={checkOutAt} onChange={(e) => setCheckOutAt(e.target.value)} style={{ margin: '6px 0 14px', width: '100%' }} />

        {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}

        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" onClick={handleSave} disabled={saving} style={{ flex: 1 }}>
            {saving ? 'Saving…' : 'Save'}
          </button>
          <button
            type="button"
            className="btn"
            style={{ background: 'transparent', color: 'var(--ivgva-muted)' }}
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// Warning modal shown before closing a live session — closing disables
// scanning for the session and is intentionally destructive, so the user
// must explicitly confirm. Mirrors the EditRecordModal pattern in this file.
function CloseSessionModal({ onCancel, onConfirm }) {
  const [closing, setClosing] = useState(false);

  async function handleConfirm() {
    setClosing(true);
    await onConfirm();
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50
    }}>
      <div className="card" style={{ width: 380 }}>
        <h3 style={{ marginTop: 0 }}>Close Event?</h3>
        <p style={{ margin: '0 0 18px', lineHeight: 1.5 }}>
          Are you sure you want to close this event? Scanning will be disabled
          immediately and members will no longer be able to check in or out.
        </p>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn"
            style={{ background: 'transparent', color: 'var(--ivgva-muted)' }}
            onClick={onCancel}
            disabled={closing}
          >
            Cancel
          </button>
          <button className="btn" onClick={handleConfirm} disabled={closing} style={{ flex: 1 }}>
            {closing ? 'Closing…' : 'Close Event'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Color/label lookup for the post-scan feedback banner. 'late' and 'present'
// only apply to check-ins (check-out responses don't carry a status).
const FEEDBACK_STYLES = {
  present: { bg: 'var(--ivgva-green-dark, #15803d)', label: 'PRESENT' },
  late: { bg: 'var(--ivgva-orange, #d97706)', label: 'LATE' },
  error: { bg: 'var(--ivgva-red, #dc2626)', label: null },
  'checked-out': { bg: 'var(--ivgva-green-dark, #15803d)', label: null },
  queued: { bg: 'var(--ivgva-blue, #177FE1)', label: 'SAVED OFFLINE' }
};

// Visitors who attend without a member QR pass (e.g. a tenant or a relative
// standing in). Logged by name, optionally with the member who brought them.
function GuestLog({ sessionId, disabled }) {
  const [guests, setGuests] = useState([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    api.listGuests(sessionId).then((r) => setGuests(r.guests || [])).catch((e) => setError(e.message));
  }, [sessionId]);
  useEffect(() => { load(); }, [load]);

  async function add(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api.logGuest(name.trim(), sessionId, null);
      setName('');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ marginTop: 12, padding: 12 }}>
      <button type="button" className="btn-ghost" onClick={() => setOpen((v) => !v)}
        style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 0, background: 'none', border: 0, color: 'var(--ivgva-navy)', cursor: 'pointer', fontWeight: 700 }}>
        <span>Guests ({guests.length})</span>
        <span>{open ? '−' : '+'}</span>
      </button>
      {open && (
        <>
          <form onSubmit={add} style={{ display: 'flex', gap: 6, marginTop: 10 }}>
            <input className="input" placeholder="Guest full name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} disabled={disabled || busy} style={{ flex: 1, minWidth: 0 }} />
            <button className="btn" type="submit" disabled={disabled || busy || !name.trim()} style={{ padding: '6px 12px' }}>Log</button>
          </form>
          {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 12, margin: '6px 0 0' }}>{error}</p>}
          <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0', fontSize: 13, maxHeight: 180, overflowY: 'auto' }}>
            {guests.map((g) => (
              <li key={g.id} style={{ padding: '4px 0', borderBottom: '1px solid var(--ivgva-border)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span>{g.full_name}</span>
                <span style={{ color: 'var(--ivgva-muted)' }}>{g.check_in_at ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(g.check_in_at) ? g.check_in_at : `${g.check_in_at.replace(' ', 'T')}Z`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}</span>
              </li>
            ))}
            {!guests.length && <li style={{ color: 'var(--ivgva-muted)' }}>No guests logged.</li>}
          </ul>
        </>
      )}
    </div>
  );
}

export default function AttendanceLive() {
  const { id } = useParams();
  const [session, setSession] = useState(null);
  const [records, setRecords] = useState([]);
  const [mode, setMode] = useState('check-in'); // 'check-in' | 'check-out'
  const [feedback, setFeedback] = useState(null); // { kind, text, statusLabel }
  const [editingRecord, setEditingRecord] = useState(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [manualValue, setManualValue] = useState('');
  const manualInputRef = useRef(null);

  // Tracked in a ref, not state — this is purely for debouncing repeat scan
  // frames and doesn't need to trigger a re-render.
  const lastScannedRef = useRef(null);
  const [offlineCount, setOfflineCount] = useState(() => pendingScans(id).length);
  const [connectionLost, setConnectionLost] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      // Replay scans queued while the server was unreachable, first.
      if (pendingScans().length) {
        const { sent, failed } = await flushScans(api);
        setOfflineCount(pendingScans(id).length);
        if (sent || failed.length) {
          setFeedback({
            kind: failed.length ? 'error' : 'checked-out',
            text: `Synced ${sent} offline scan(s)${failed.length ? `, ${failed.length} rejected: ${failed[0].error}` : ''}`,
            statusLabel: null
          });
          setTimeout(() => setFeedback(null), 5000);
        }
      }
      const [s, a] = await Promise.all([api.getSession(id), api.liveAttendance(id)]);
      setSession(s.session);
      setRecords(a.attendance);
      setConnectionLost(false);
    } catch (err) {
      if (err.status === 0) setConnectionLost(true);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
    const interval = setInterval(loadAll, 4000); // poll for live updates
    return () => clearInterval(interval);
  }, [loadAll]);

  // Stable across re-renders (only changes if id or mode actually change) —
  // this is what stops <QRScanner> from tearing down and restarting the
  // camera on every 4-second poll. Previously this was a plain function
  // recreated on every render, which QRScanner's effect depends on via
  // `onScan`, causing the camera to restart constantly (the flicker).
  //
  // Shared by both the camera scanner and the manual "paste ID" box below,
  // so scanning and typing behave identically — including the late/present
  // feedback.
  const handleScan = useCallback(async (qrValue) => {
    if (qrValue === lastScannedRef.current) return; // debounce repeat frames/submits
    lastScannedRef.current = qrValue;
    setTimeout(() => { lastScannedRef.current = null; }, 2500);

    try {
      const result = mode === 'check-in'
        ? await api.checkIn(id, qrValue)
        : await api.checkOut(id, qrValue);

      if (mode === 'check-in') {
        // result.status is 'present' or 'late', set server-side from the
        // session's check-in window — surfaced immediately here.
        setFeedback({
          kind: result.status === 'late' ? 'late' : 'present',
          text: `${result.member.fullName} — checked in`,
          statusLabel: FEEDBACK_STYLES[result.status === 'late' ? 'late' : 'present'].label
        });
      } else {
        setFeedback({ kind: 'checked-out', text: `${result.member.fullName} — checked out`, statusLabel: null });
      }
      await loadAll();
    } catch (err) {
      if (err.status === 0) {
        // Server unreachable: keep the scan on this device and sync later.
        queueScan({ sessionId: id, qrValue, type: mode });
        setOfflineCount(pendingScans(id).length);
        setConnectionLost(true);
        setFeedback({ kind: 'queued', text: 'No connection — scan saved on this device', statusLabel: FEEDBACK_STYLES.queued.label });
      } else {
        setFeedback({ kind: 'error', text: err.message, statusLabel: null });
      }
    }
    setTimeout(() => setFeedback(null), 3500);
  }, [id, mode, loadAll]);

  function handleManualSubmit(e) {
    e.preventDefault();
    const value = manualValue.trim();
    if (!value) return;
    handleScan(value);
    setManualValue('');
    manualInputRef.current?.focus();
  }

  async function handleUndo(record) {
    DeleteConfirmationModal.open({
      title: 'Remove Attendance Record',
      message: `Remove this attendance record for ${record.full_name}? They will need to scan again.`,
      confirmText: 'Remove',
      cancelText: 'Cancel',
      onConfirm: async () => {
        try {
          await api.deleteAttendanceRecord(record.id);
          await loadAll();
        } catch (err) {
          setFeedback({ kind: 'error', text: err.message, statusLabel: null });
          setTimeout(() => setFeedback(null), 3000);
        }
      },
      onClose: () => setFeedback(null)
    });
  }

  async function handleSaveEdit(recordId, payload) {
    await api.updateAttendanceRecord(recordId, payload);
    await loadAll();
  }

  async function handleCloseSession() {
    try {
      await api.closeSession(id);
      await loadAll();
      setConfirmClose(false);
      setFeedback({ kind: 'checked-out', text: 'Event closed', statusLabel: null });
    } catch (err) {
      setConfirmClose(false);
      setFeedback({ kind: 'error', text: err.message, statusLabel: null });
    }
    setTimeout(() => setFeedback(null), 3000);
  }

  if (!session) return <div style={{ padding: 24 }}>Loading…</div>;

  const feedbackStyle = feedback ? FEEDBACK_STYLES[feedback.kind] : null;

  return (
    <div style={{ padding: 24, maxWidth: 1000, margin: '0 auto' }}>
      <h1>Live Attendance</h1>
      <SessionHeader session={session} />

      {(connectionLost || offlineCount > 0) && (
        <div className="card" style={{ borderLeft: '4px solid var(--ivgva-blue)', marginBottom: 12, fontSize: 14 }}>
          {connectionLost ? 'Connection to the server lost. ' : ''}
          {offlineCount > 0
            ? `${offlineCount} scan(s) saved on this device will upload automatically when the connection returns.`
            : 'Scans will be saved on this device until it reconnects.'}
        </div>
      )}

      {session.status !== 'open' && (
        <p style={{ color: 'var(--ivgva-red)' }}>This event is not open — scanning is disabled.</p>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 20, alignItems: 'start' }}>
        <div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <button className="btn-outline" onClick={() => setConfirmClose(true)}>Close Event</button>
            <button
              className={mode === 'check-in' ? 'btn' : 'btn-outline'}
              onClick={() => setMode('check-in')}
            >Check In</button>
            <button
              className={mode === 'check-out' ? 'btn' : 'btn-outline'}
              onClick={() => setMode('check-out')}
            >Check Out</button>
          </div>

          {session.status === 'open' && <QRScanner onScan={handleScan} />}

          <GuestLog sessionId={id} disabled={session.status !== 'open'} />

          {feedback && (
            <div
              style={{
                marginTop: 12,
                padding: '10px 14px',
                borderRadius: 8,
                background: feedbackStyle.bg,
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 600 }}>{feedback.text}</span>
              {feedback.statusLabel && (
                <span style={{
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: 0.5,
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.2)'
                }}>
                  {feedback.statusLabel}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="card" style={{ padding: 0, width: 'fit-content', maxWidth: '100%', overflowX: 'auto' }}>
          <table style={{ width: 'auto', minWidth: 780, borderCollapse: 'collapse', fontSize: 14, tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: 150 }} />
              <col style={{ width: 240 }} />
              <col style={{ width: 110 }} />
              <col style={{ width: 110 }} />
              <col style={{ width: 90 }} />
              <col style={{ width: 130 }} />
            </colgroup>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--ivgva-border)' }}>
                <th style={{ padding: '12px 14px' }}>Member</th>
                <th style={{ padding: '12px 14px' }}>Address</th>
                <th style={{ padding: '12px 14px' }}>In</th>
                <th style={{ padding: '12px 14px' }}>Out</th>
                <th style={{ padding: '12px 14px' }}>Status</th>
                <th style={{ padding: '12px 14px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <AttendanceRow
                  key={r.id}
                  record={r}
                  onEdit={() => setEditingRecord(r)}
                  onUndo={() => handleUndo(r)}
                />
              ))}
              {records.length === 0 && (
                <tr><td colSpan={6} style={{ padding: 16, color: 'var(--ivgva-muted)' }}>No check-ins yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editingRecord && (
        <EditRecordModal
          record={editingRecord}
          onClose={() => setEditingRecord(null)}
          onSave={handleSaveEdit}
        />
      )}

      {confirmClose && (
        <CloseSessionModal
          onCancel={() => setConfirmClose(false)}
          onConfirm={handleCloseSession}
        />
      )}
    </div>
  );
}