import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useDraft } from '../hooks/useDraft.js';
import DraftNotice from '../components/DraftNotice.jsx';

const EMPTY_EVENT = {
  name: '', description: '', scheduledStart: '', timeInStart: '', timeInEnd: '',
  timeOutStart: '', timeOutEnd: '',
  latePenaltyAmount: '', absentPenaltyAmount: ''
};

export default function SessionCreate() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY_EVENT);
  const draft = useDraft('event-create', form, setForm, { baseline: EMPTY_EVENT });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payload = {
        ...form,
        latePenaltyAmount: form.latePenaltyAmount === '' ? null : Number(form.latePenaltyAmount),
        absentPenaltyAmount: form.absentPenaltyAmount === '' ? null : Number(form.absentPenaltyAmount)
      };
      const { session } = await api.createSession(payload);
      await draft.clear();
      navigate(`/sessions/${session.id}/manage`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ padding: 24, maxWidth: 560, margin: '0 auto' }}>
      <h1>Create Event</h1>
      <form onSubmit={handleSubmit} className="card">
        <DraftNotice restoredAt={draft.restoredAt} onDiscard={() => { draft.clear(); setForm(EMPTY_EVENT); }} />
        <label style={{ fontSize: 13, fontWeight: 600 }}>Event name</label>
        <input className="input" style={{ margin: '6px 0 14px' }}
          value={form.name} onChange={(e) => set('name', e.target.value)} required />

        <label style={{ fontSize: 13, fontWeight: 600 }}>Description (optional)</label>
        <textarea className="input" rows={3} style={{ margin: '6px 0 14px' }}
          value={form.description} onChange={(e) => set('description', e.target.value)} />

        <label style={{ fontSize: 13, fontWeight: 600 }}>Scheduled to start</label>
        <input className="input" type="datetime-local" style={{ margin: '6px 0 14px' }}
          value={form.scheduledStart} onChange={(e) => set('scheduledStart', e.target.value)} required />

        <label style={{ fontSize: 13, fontWeight: 600 }}>Time In</label>
        <div style={{ display: 'flex', gap: 8, margin: '6px 0 14px' }}>
          <input className="input" type="time" style={{ flex: 1 }}
            value={form.timeInStart} onChange={(e) => set('timeInStart', e.target.value)} required />
          <input className="input" type="time" style={{ flex: 1 }}
            value={form.timeInEnd} onChange={(e) => set('timeInEnd', e.target.value)} required />
        </div>

        <label style={{ fontSize: 13, fontWeight: 600 }}>Time Out</label>
        <div style={{ display: 'flex', gap: 8, margin: '6px 0 14px' }}>
          <input className="input" type="time" style={{ flex: 1 }}
            value={form.timeOutStart} onChange={(e) => set('timeOutStart', e.target.value)} required />
          <input className="input" type="time" style={{ flex: 1 }}
            value={form.timeOutEnd} onChange={(e) => set('timeOutEnd', e.target.value)} required />
        </div>

        <div style={{ display: 'flex', gap: 14, margin: '6px 0 4px' }}>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 13, fontWeight: 600 }}>Late fee (optional)</label>
            <input className="input" type="number" min={0} step="0.01" placeholder="e.g. 20"
              style={{ margin: '6px 0 14px', width: '100%' }}
              value={form.latePenaltyAmount}
              onChange={(e) => set('latePenaltyAmount', e.target.value)} />
          </div>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 13, fontWeight: 600 }}>Absent fee (optional)</label>
            <input className="input" type="number" min={0} step="0.01" placeholder="e.g. 50"
              style={{ margin: '6px 0 14px', width: '100%' }}
              value={form.absentPenaltyAmount}
              onChange={(e) => set('absentPenaltyAmount', e.target.value)} />
          </div>
        </div>
        <p style={{ fontSize: 12, color: 'var(--ivgva-muted)', marginTop: -8, marginBottom: 14 }}>
          Set these once here — on the Penalties page, picking this event for a Late or Absent
          penalty will auto-fill the amount, so you won't have to type it in for every member.
        </p>

        {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}

        <button className="btn" type="submit" disabled={loading}>
          {loading ? 'Creating…' : 'Create Event'}
        </button>
      </form>
    </div>
  );
}