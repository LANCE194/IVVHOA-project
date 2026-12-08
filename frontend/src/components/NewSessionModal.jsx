import React, { useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useDraft } from '../hooks/useDraft.js';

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

const EMPTY_FORM = {
  sessionName: '',
  sessionDescription: '',
  location: '',
  scheduledStart: '',
  timeInStart: '',
  timeInEnd: '',
  timeOutStart: '',
  timeOutEnd: '',
  latePenalty: '',
  absentPenalty: ''
};

export default function NewSessionModal({ isOpen, onClose, onCreated }) {
  const { user } = useAuth();
  const canCreate = user?.role === 'admin' || user?.role === 'secretary';

  const [form, setForm] = useState(EMPTY_FORM);

  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  // Unfinished event forms survive closing the dialog or the app.
  const draft = useDraft('new-session', form, setForm, { enabled: isOpen && canCreate, baseline: EMPTY_FORM });
  const [fieldErrors, setFieldErrors] = useState({});

  if (!isOpen) return null;

  function updateForm(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function validateTimes() {
    const errors = {};
    if (form.timeInStart && form.timeInEnd && form.timeInStart >= form.timeInEnd) {
      errors.timeInEnd = 'End time must be after start time.';
    }
    if (form.timeOutStart && form.timeOutEnd && form.timeOutStart >= form.timeOutEnd) {
      errors.timeOutEnd = 'End time must be after start time.';
    }
    if (form.timeInEnd && form.timeOutStart && form.timeInEnd > form.timeOutStart) {
      errors.timeOutStart = 'Time Out must start after Time In ends.';
    }
    return errors;
  }

  async function handleSubmit(e) {
    e?.preventDefault();
    setError(null);
    setFieldErrors({});
    setIsSaving(true);

    const timeErrors = validateTimes();
    if (Object.keys(timeErrors).length > 0) {
      setFieldErrors(timeErrors);
      setIsSaving(false);
      return;
    }

    try {
      const payload = {
        name: form.sessionName,
        description: form.sessionDescription || null,
        location: form.location || null,
        scheduledStart: form.scheduledStart,
        timeInStart: form.timeInStart,
        timeInEnd: form.timeInEnd,
        timeOutStart: form.timeOutStart,
        timeOutEnd: form.timeOutEnd,
        latePenaltyAmount: form.latePenalty === '' ? null : Number(form.latePenalty),
        absentPenaltyAmount: form.absentPenalty === '' ? null : Number(form.absentPenalty)
      };
      const { session } = await api.createSession(payload);
      await draft.clear();
      setForm(EMPTY_FORM);
      if (onCreated) onCreated(session);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSaving(false);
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
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h3 style={{ margin: 0, fontSize: 20 }}>New Event</h3>
          <button
            className="btn-outline"
            style={{ padding: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onClick={onClose}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              style={{ margin: 0 }}
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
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

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
          {draft.restoredAt && (
            <div style={{ fontSize: 13, color: 'var(--ivgva-muted)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span>Restored your unsaved draft.</span>
              <button type="button" className="btn-ghost" onClick={() => { draft.clear(); setForm(EMPTY_FORM); }}>Discard draft</button>
            </div>
          )}
          <section style={SECTION_STYLE}>
            <h4 style={SECTION_HEADER_STYLE}>Details</h4>

            <div>
              <label style={LABEL_STYLE}>Event name</label>
              <input
                className="input"
                style={{ marginTop: 8, width: '100%' }}
                value={form.sessionName}
                onChange={(e) => updateForm('sessionName', e.target.value)}
                required
              />
            </div>

            <div>
              <label style={LABEL_STYLE}>Description (optional)</label>
              <textarea
                className="input"
                rows={3}
                style={{ marginTop: 8, width: '100%' }}
                value={form.sessionDescription}
                onChange={(e) => updateForm('sessionDescription', e.target.value)}
              />
            </div>

            <div>
              <label style={LABEL_STYLE}>Location (optional)</label>
              <input
                className="input"
                style={{ marginTop: 8, width: '100%' }}
                value={form.location}
                onChange={(e) => updateForm('location', e.target.value)}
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
                type="date"
                style={{ marginTop: 8, width: '100%' }}
                value={form.scheduledStart}
                onChange={(e) => updateForm('scheduledStart', e.target.value)}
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
                  onChange={(e) => updateForm('timeInStart', e.target.value)}
                  required
                />
                <input
                  className="input"
                  type="time"
                  style={{
                    flex: 1,
                    borderColor: fieldErrors.timeInEnd ? 'var(--ivgva-red)' : undefined
                  }}
                  value={form.timeInEnd}
                  onChange={(e) => updateForm('timeInEnd', e.target.value)}
                  required
                />
              </div>
              {fieldErrors.timeInEnd && (
                <p style={{ color: 'var(--ivgva-red)', fontSize: 12, margin: '4px 0 0' }}>
                  {fieldErrors.timeInEnd}
                </p>
              )}
            </div>

            <div>
              <label style={LABEL_STYLE}>Time Out</label>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input
                  className="input"
                  type="time"
                  style={{
                    flex: 1,
                    borderColor: fieldErrors.timeOutStart ? 'var(--ivgva-red)' : undefined
                  }}
                  value={form.timeOutStart}
                  onChange={(e) => updateForm('timeOutStart', e.target.value)}
                  required
                />
                <input
                  className="input"
                  type="time"
                  style={{
                    flex: 1,
                    borderColor: fieldErrors.timeOutEnd ? 'var(--ivgva-red)' : undefined
                  }}
                  value={form.timeOutEnd}
                  onChange={(e) => updateForm('timeOutEnd', e.target.value)}
                  required
                />
              </div>
              {fieldErrors.timeOutStart && (
                <p style={{ color: 'var(--ivgva-red)', fontSize: 12, margin: '4px 0 0' }}>
                  {fieldErrors.timeOutStart}
                </p>
              )}
              {fieldErrors.timeOutEnd && (
                <p style={{ color: 'var(--ivgva-red)', fontSize: 12, margin: '4px 0 0' }}>
                  {fieldErrors.timeOutEnd}
                </p>
              )}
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
                value={form.latePenalty}
                onChange={(e) => updateForm('latePenalty', e.target.value)}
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
                value={form.absentPenalty}
                onChange={(e) => updateForm('absentPenalty', e.target.value)}
                placeholder="e.g. 150"
              />
            </div>

            {(form.latePenalty !== '' || form.absentPenalty !== '') && (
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
              disabled={isSaving}
              style={{ flex: 1 }}
            >
              {isSaving ? 'Creating…' : 'Create Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}