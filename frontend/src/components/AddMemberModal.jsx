import React, { useEffect, useState } from 'react';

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
const INPUT_STYLE = { marginTop: 8, width: '100%' };
const BUTTON_GROUP_STYLE = { display: 'flex', gap: 8, justifyContent: 'flex-end' };

const ROLES = ['active', 'inactive'];

const STATUS_COLOR = {
  active: 'var(--ivgva-green)',
  inactive: 'var(--ivgva-red)'
};

const INITIAL_FORM = {
  fullName: '',
  proxyName: '',
  address: '',
  phone: '',
  email: '',
  householdId: '',
  status: 'active'
};

export default function AddMemberModal({ isOpen, onClose, onConfirm, memberId, initialValues }) {
  const isEdit = Boolean(memberId);
  const [form, setForm] = useState(() => ({ ...INITIAL_FORM, ...(initialValues || {}) }));
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen && initialValues) {
      setForm(initialValues);
    }
  }, [isOpen, initialValues]);

  if (!isOpen) return null;

  function updateForm(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      await onConfirm(form);
      setForm({ ...INITIAL_FORM });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  }

  const title = isEdit ? 'Edit Member' : 'Add Member';
  const submitLabel = isEdit
    ? (isSaving ? 'Saving…' : 'Save Changes')
    : (isSaving ? 'Adding…' : 'Add Member');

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
          width: 520,
          maxWidth: '90vw',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: 24,
          border: '1px solid var(--ivgva-border)',
          boxShadow: 'var(--ivgva-shadow-elevated)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h3 style={{ margin: 0, fontSize: 20 }}>{title}</h3>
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
          <section style={SECTION_STYLE}>
            <h4 style={SECTION_HEADER_STYLE}>Personal Details</h4>

            <div>
              <label style={LABEL_STYLE}>Full name</label>
              <input
                className="input"
                style={INPUT_STYLE}
                value={form.fullName}
                onChange={(e) => updateForm('fullName', e.target.value)}
                placeholder="e.g. John Tan"
                required
              />
            </div>

            <div>
              <label style={LABEL_STYLE}>Proxy name</label>
              <input
                className="input"
                style={INPUT_STYLE}
                value={form.proxyName}
                onChange={(e) => updateForm('proxyName', e.target.value)}
                placeholder="e.g. Juan Dela Cruz"
              />
            </div>

            <div>
              <label style={LABEL_STYLE}>Address</label>
              <input
                className="input"
                style={INPUT_STYLE}
                value={form.address}
                onChange={(e) => updateForm('address', e.target.value)}
                placeholder="e.g. 12 Orchard Road, #05-12"
              />
            </div>

            <div>
              <label style={LABEL_STYLE}>Phone</label>
              <input
                className="input"
                style={INPUT_STYLE}
                value={form.phone}
                onChange={(e) => updateForm('phone', e.target.value)}
                placeholder="e.g. 9123 4567"
              />
            </div>

            <div>
              <label style={LABEL_STYLE}>Email</label>
              <input
                className="input"
                style={INPUT_STYLE}
                type="email"
                value={form.email}
                onChange={(e) => updateForm('email', e.target.value)}
                placeholder="e.g. john@example.com"
              />
            </div>

            <div>
              <label style={LABEL_STYLE}>Household ID (optional)</label>
              <input
                className="input"
                style={INPUT_STYLE}
                value={form.householdId}
                onChange={(e) => updateForm('householdId', e.target.value)}
                placeholder="e.g. H-1001"
              />
            </div>

            {isEdit && (
              <div>
                <label style={LABEL_STYLE}>Status</label>
                <select
                  className="input"
                  style={{ ...INPUT_STYLE, color: STATUS_COLOR[form.status] || 'inherit', fontWeight: 600 }}
                  value={form.status}
                  onChange={(e) => updateForm('status', e.target.value)}
                >
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            )}
          </section>

          <div style={BUTTON_GROUP_STYLE}>
            <button
              className="btn-outline"
              type="button"
              onClick={onClose}
              style={{ flex: 1 }}
              disabled={isSaving}
            >
              Cancel
            </button>
            <button
              className="btn"
              type="submit"
              disabled={isSaving}
              style={{ flex: 1 }}
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}