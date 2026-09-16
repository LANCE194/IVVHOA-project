import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal.jsx';

const ROLES = ['secretary', 'treasurer', 'admin'];
const STATUSES = ['active', 'inactive'];

export default function MemberManage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    proxyName: '',
    email: '',
    phone: '',
    password: '',
    role: 'secretary',
    status: 'active'
  });
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const [penalties, setPenalties] = useState([]);
  const [penaltiesError, setPenaltiesError] = useState(null);
  const [deletingPenaltyId, setDeletingPenaltyId] = useState(null);
  const [deletingPenalty, setDeletingPenalty] = useState(false);

  function loadPenalties() {
    if (!isEdit) return;
    api.memberPenalties(id)
      .then((d) => setPenalties(d.penalties || []))
      .catch((e) => setPenaltiesError(e.message));
  }

  useEffect(() => {
    if (!isEdit) return;
    api.getMember(id)
      .then((d) => {
        const m = d.member;
        setForm({
          fullName: m.fullName ?? m.full_name ?? '',
          proxyName: m.proxyName ?? m.proxy_name ?? '',
          email: m.email ?? '',
          phone: m.phone ?? '',
          password: '',
          role: m.role ?? 'secretary',
          status: m.status ?? 'active'
        });
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    loadPenalties();
  }, [id, isEdit]);

  // Same DELETE /payments/penalties/:id used on the Penalties page — deleting
  // a penalty here is the same permanent delete, just triggered from the
  // member's own edit screen instead of the penalties table.
  async function handleDeletePenalty(p) {
    setDeletingPenalty(true);
  }

  async function handleDeletePermanentlyPenalty(pId) {
    if (deletingPenalty) {
      try {
        await api.deletePenalty(pId);
        loadPenalties();
      } catch (err) {
        setPenaltiesError(err.message);
      } finally {
        setDeletingPenalty(false);
      }
    }
  }

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = { ...form };
      // Don't send a blank password on edit — leave the existing one alone.
      if (isEdit && !payload.password) delete payload.password;

      if (isEdit) {
        await api.updateMember(id, payload);
      } else {
        await api.createMember(payload);
      }
      navigate('/members', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div style={{ padding: 24 }}>Loading…</div>;

  return (
    <div style={{ padding: 24, maxWidth: 560, margin: '0 auto' }}>
      <h1 style={{ marginBottom: 4 }}>{isEdit ? 'Edit Member' : 'Add Member'}</h1>
      <p style={{ color: 'var(--ivgva-muted)', fontSize: 14, marginTop: 0 }}>
        {isEdit ? 'Update this member\'s details.' : 'Create a new member account.'}
      </p>

      <form onSubmit={handleSubmit} className="card">
        <label style={{ fontSize: 13, fontWeight: 600 }}>Full name</label>
        <input
          className="input"
          type="text"
          value={form.fullName}
          onChange={(e) => set('fullName', e.target.value)}
          required
          style={{ margin: '6px 0 14px', width: '100%' }}
        />

        <label style={{ fontSize: 13, fontWeight: 600 }}>Proxy name</label>
        <input
          className="input"
          type="text"
          value={form.proxyName}
          onChange={(e) => set('proxyName', e.target.value)}
          style={{ margin: '6px 0 14px', width: '100%' }}
        />

        <label style={{ fontSize: 13, fontWeight: 600 }}>Email</label>
        <input
          className="input"
          type="email"
          value={form.email}
          onChange={(e) => set('email', e.target.value)}
          required
          style={{ margin: '6px 0 14px', width: '100%' }}
        />

        <label style={{ fontSize: 13, fontWeight: 600 }}>Phone</label>
        <input
          className="input"
          type="tel"
          value={form.phone}
          onChange={(e) => set('phone', e.target.value)}
          style={{ margin: '6px 0 14px', width: '100%' }}
        />

        <label style={{ fontSize: 13, fontWeight: 600 }}>
          {isEdit ? 'New password (leave blank to keep current)' : 'Temporary password'}
        </label>
        <input
          className="input"
          type="password"
          value={form.password}
          onChange={(e) => set('password', e.target.value)}
          required={!isEdit}
          style={{ margin: '6px 0 14px', width: '100%' }}
        />

        <div style={{ display: 'flex', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 13, fontWeight: 600 }}>Role</label>
            <select
              className="input"
              value={form.role}
              onChange={(e) => set('role', e.target.value)}
              style={{ margin: '6px 0 14px', width: '100%' }}
            >
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 13, fontWeight: 600 }}>Status</label>
            <select
              className="input"
              value={form.status}
              onChange={(e) => set('status', e.target.value)}
              style={{ margin: '6px 0 14px', width: '100%' }}
            >
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>

        {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}

        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          <button className="btn" type="submit" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Member'}
          </button>
          <button
            type="button"
            className="btn"
            style={{ background: 'transparent', color: 'var(--ivgva-muted)' }}
            onClick={() => navigate('/members')}
            disabled={saving}
          >
            Cancel
          </button>
        </div>
      </form>

      {isEdit && (
        <div className="card" style={{ marginTop: 20 }}>
          <h3 style={{ marginTop: 0 }}>Penalties</h3>
          {penaltiesError && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{penaltiesError}</p>}
          {penalties.length === 0 && !penaltiesError && (
            <p style={{ color: 'var(--ivgva-muted)', fontSize: 14 }}>No penalties for this member.</p>
          )}
          {penalties.map((p) => (
            <div key={p.id} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '10px 0', borderBottom: '1px solid var(--ivgva-border)'
            }}>
              <div>
                <strong style={{ textTransform: 'capitalize' }}>{p.reason}</strong>
                <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--ivgva-muted)' }}>
                  ₱{p.amount} · paid ₱{p.amount_paid} · {p.status}
                </p>
              </div>
              <DeleteConfirmationModal
                isOpen={deletingPenalty === p.id}
                onClose={() => setDeletingPenalty(false)}
                onConfirm={() => handleDeletePermanentlyPenalty(p.id)}
                title="Delete Penalty"
                message={`Permanently delete this ₱${p.amount} ${p.reason} penalty? This cannot be undone.`}
              />
              {deletingPenalty === p.id && (
                <button className="btn-outline" style={{ padding: '0.2em 0.7em', fontSize: '0.857em', color: 'var(--ivgva-red)', borderColor: 'var(--ivgva-red)' }} disabled>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" style={{ margin: 0 }}>
                    <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  Deleting…
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}