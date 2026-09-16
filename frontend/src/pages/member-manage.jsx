import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../api/client.js';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal.jsx';

export default function MemberManage() {
  const { id } = useParams(); // undefined = create mode
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [form, setForm] = useState({ fullName: '', proxyName: '', address: '', phone: '', email: '', householdId: '' });
  const [status, setStatus] = useState('active');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [deliveryResult, setDeliveryResult] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (isEdit) {
      api.getMember(id).then((d) => {
        const m = d.member;
        setForm({ fullName: m.full_name, proxyName: m.proxy_name || '', address: m.address || '', phone: m.phone || '', email: m.email || '', householdId: m.household_id || '' });
        setStatus(m.status);
      }).catch((e) => setError(e.message));
    }
  }, [id]);

  function set(field, value) { setForm((f) => ({ ...f, [field]: value })); }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isEdit) {
        await api.updateMember(id, { ...form, status });
        navigate(`/members/${id}/profile`);
      } else {
        const { member } = await api.createMember(form);
        navigate(`/members/${member.id}/profile`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDeletePermanently() {
    setDeleting(true);
    setError(null);
    try {
      await api.deleteMember(id);
      navigate('/members');
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  async function handleDeliverQr(channel) {
    try {
      const res = await api.deliverQr(id, channel);
      setDeliveryResult(res.result.sent ? `QR sent via ${channel}.` : `QR not sent: ${res.result.reason}`);
    } catch (err) {
      setDeliveryResult('Error: ' + err.message);
    }
  }

  return (
    <div style={{ padding: 24, maxWidth: 560, margin: '0 auto' }}>
      <h1>{isEdit ? 'Edit Member' : 'Add Member'}</h1>

      <form onSubmit={handleSubmit} className="card" style={{ marginBottom: 16 }}>
        <label style={{ fontSize: 13, fontWeight: 600 }}>Full name</label>
        <input className="input" value={form.fullName} onChange={(e) => set('fullName', e.target.value)} required style={{ margin: '6px 0 12px' }} />

        <label style={{ fontSize: 13, fontWeight: 600 }}>Proxy name</label>
        <input className="input" value={form.proxyName} onChange={(e) => set('proxyName', e.target.value)} style={{ margin: '6px 0 12px' }} />

        <label style={{ fontSize: 13, fontWeight: 600 }}>Address</label>
        <input className="input" value={form.address} onChange={(e) => set('address', e.target.value)} style={{ margin: '6px 0 12px' }} />

        <label style={{ fontSize: 13, fontWeight: 600 }}>Phone</label>
        <input className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} style={{ margin: '6px 0 12px' }} />

        <label style={{ fontSize: 13, fontWeight: 600 }}>Email</label>
        <input className="input" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} style={{ margin: '6px 0 12px' }} />

        <label style={{ fontSize: 13, fontWeight: 600 }}>Household ID (optional)</label>
        <input className="input" value={form.householdId} onChange={(e) => set('householdId', e.target.value)} style={{ margin: '6px 0 12px' }} />

        {isEdit && (
          <>
            <label style={{ fontSize: 13, fontWeight: 600 }}>Status</label>
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} style={{ margin: '6px 0 12px' }}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </>
        )}

        {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}

        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button className="btn" type="submit" disabled={loading}>{loading ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Member'}</button>
          {isEdit && <button className="btn-outline" type="button" style={{ color: 'var(--ivgva-red)', borderColor: 'var(--ivgva-red)' }} onClick={() => setShowDeleteConfirm(true)}>Delete</button>}
          <Link to={isEdit ? `/members/${id}/profile` : '/members'} className="btn-outline" style={{ textDecoration: 'none', padding: '10px 18px' }}>Cancel</Link>
        </div>
      </form>

      {isEdit && (
        <DeleteConfirmationModal
          isOpen={showDeleteConfirm}
          onClose={() => setShowDeleteConfirm(false)}
          onConfirm={handleDeletePermanently}
          title="Delete Member"
          message="Permanently delete this member? This cannot be undone and all associated attendance records will be lost."
          confirmText={deleting ? 'Deleting…' : 'Delete'}
        />
      )}

      {isEdit && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>QR Code Delivery</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-outline" onClick={() => handleDeliverQr('email')}>Send via Email</button>
            <button className="btn-outline" onClick={() => handleDeliverQr('sms')}>Send via SMS</button>
          </div>
          {deliveryResult && <p style={{ fontSize: 13, marginTop: 10, color: 'var(--ivgva-muted)' }}>{deliveryResult}</p>}
        </div>
      )}
    </div>
  );
}