import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client.js';

export default function ContributionModal({ onClose, onSubmit }) {
  const [members, setMembers] = useState([]);
  const [purposes, setPurposes] = useState([]);
  const [memberId, setMemberId] = useState('');
  const [purposeId, setPurposeId] = useState('');
  const [expectedAmount, setExpectedAmount] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const [memberPaid, setMemberPaid] = useState(0);
  const [memberPaidCount, setMemberPaidCount] = useState(0);
  const [loadingPaid, setLoadingPaid] = useState(false);

  useEffect(() => {
    api.listMembers().then((d) => setMembers(d.members || [])).catch((e) => setError(e.message));
    api.listPurposes().then((d) => setPurposes(d.purposes || [])).catch(() => {});
  }, []);

  const fetchPaymentHistory = useCallback(async (memId, purpId) => {
    if (!memId || !purpId) {
      setMemberPaid(0);
      setMemberPaidCount(0);
      return;
    }
    const purpose = purposes.find((p) => p.id === purpId);
    if (!purpose) return;

    setLoadingPaid(true);
    try {
      const result = await api.memberPurposeContributions(memId, purpose.name);
      setMemberPaid(result.totalPaid || 0);
      setMemberPaidCount(result.count || 0);
    } catch {
      setMemberPaid(0);
      setMemberPaidCount(0);
    } finally {
      setLoadingPaid(false);
    }
  }, [purposes]);

  useEffect(() => {
    if (memberId && purposeId) {
      fetchPaymentHistory(memberId, purposeId);
    } else {
      setMemberPaid(0);
      setMemberPaidCount(0);
    }
  }, [memberId, purposeId, fetchPaymentHistory]);

  const expectedNum = Number(expectedAmount) || 0;
  const remaining = expectedNum - memberPaid;
  const effectiveRemaining = Math.max(remaining, 0);

  function handleMemberChange(e) {
    setMemberId(e.target.value);
    if (purposeId) {
      fetchPaymentHistory(e.target.value, purposeId);
    }
  }

  function handlePurposeChange(e) {
    const id = e.target.value;
    setPurposeId(id);
    const found = purposes.find((p) => p.id === id);
    if (found) {
      setExpectedAmount(String(found.amount));
    } else {
      setExpectedAmount('');
      setAmount('');
    }
  }

  useEffect(() => {
    if (expectedNum > 0 && !loadingPaid) {
      if (memberPaid >= expectedNum && expectedNum > 0) {
        setAmount('0');
      } else {
        setAmount(String(effectiveRemaining));
      }
    }
  }, [expectedNum, memberPaid, effectiveRemaining, loadingPaid]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const purposeName = purposes.find((p) => p.id === purposeId)?.name || '';
      await onSubmit({
        memberId,
        amount: Number(amount),
        expectedAmount: expectedAmount ? Number(expectedAmount) : null,
        method,
        referenceNo,
        purpose: purposeName,
        notes
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(41, 45, 52, 0.5)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 12
    }}>
      <form onSubmit={handleSubmit} className="card-elevated" style={{ width: 400, maxHeight: 'calc(100dvh - 24px)', overflowY: 'auto' }}>
        <h3 style={{ marginTop: 0, marginBottom: 4, fontSize: 20 }}>Record Contribution</h3>
        <p style={{ fontSize: 13, color: 'var(--ivgva-gray)', marginTop: 0, marginBottom: 16 }}>
          Log a voluntary contribution toward a fund or event.
        </p>

        <label>Member</label>
        <select
          className="input"
          value={memberId}
          onChange={handleMemberChange}
          required
          style={{ marginBottom: 16 }}
        >
          <option value="" style={{ backgroundColor: '#241b13', color: '#f1e7d8' }}>Select member…</option>
          {members.map((m) => (
            <option key={m.id} value={m.id} style={{ backgroundColor: '#241b13', color: '#f1e7d8' }}>
              {m.full_name}
            </option>
          ))}
        </select>

        <label>Purpose *</label>
        <select
          className="input"
          value={purposeId}
          onChange={handlePurposeChange}
          required
          style={{ marginBottom: 16, }}
        >
          <option value="" style={{ backgroundColor: '#241b13', color: '#f1e7d8' }} >Select purpose…</option>
          {purposes.map((p) => (
            <option key={p.id} value={p.id} style={{ backgroundColor: '#241b13', color: '#f1e7d8' }}>
              {p.name} — ₱{p.amount.toLocaleString()}
            </option>
          ))}
        </select>

        {memberId && purposeId && expectedNum > 0 && (
          <div style={{
            background: 'var(--ivgva-surface, #2a2017)',
            border: '1px solid var(--ivgva-border, #3d3225)',
            borderRadius: 8,
            padding: '12px 14px',
            marginBottom: 12,
            fontSize: 13
          }}>
            <p style={{ margin: '0 0 8px', fontWeight: 600, fontSize: 13 }}>Payment Summary</p>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ color: 'var(--ivgva-muted)' }}>Expected Amount</span>
              <span style={{ fontWeight: 600 }}>₱{expectedNum.toLocaleString()}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ color: 'var(--ivgva-muted)' }}>Already Paid</span>
              <span style={{ fontWeight: 600 }}>
                {loadingPaid ? '…' : `₱${memberPaid.toLocaleString()}`}
                {!loadingPaid && memberPaidCount > 0 && (
                  <span style={{ fontWeight: 400, color: 'var(--ivgva-muted)' }}> ({memberPaidCount} payment{memberPaidCount !== 1 ? 's' : ''})</span>
                )}
              </span>
            </div>
            <div style={{
              borderTop: '1px solid var(--ivgva-border, #3d3225)',
              marginTop: 4,
              paddingTop: 4,
              display: 'flex',
              justifyContent: 'space-between'
            }}>
              <span style={{ fontWeight: 600 }}>Remaining Balance</span>
              <span style={{
                fontWeight: 700,
                color: effectiveRemaining === 0 && expectedNum > 0
                  ? 'var(--ivgva-success, #22c55e)'
                  : 'var(--ivgva-amber, #f59e0b)'
              }}>
                {loadingPaid ? '…' : `₱${effectiveRemaining.toLocaleString()}`}
                {effectiveRemaining === 0 && expectedNum > 0 && ' (Fully Paid)'}
              </span>
            </div>
          </div>
        )}

        <label>Amount</label>
        <input className="input" type="number" min={0.01} step="0.01" value={amount}
          onChange={(e) => setAmount(e.target.value)} required style={{ marginBottom: 16 }} />

        <label>Method</label>
        <select
          className="input"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          style={{ marginBottom: 16 }}
        >
          {[
            ['cash', 'Cash'],
            ['gcash', 'GCash'],
            ['bank_transfer', 'Bank Transfer'],
            ['check', 'Check'],
            ['other', 'Other'],
          ].map(([value, label]) => (
            <option key={value} value={value} style={{ backgroundColor: '#241b13', color: '#f1e7d8' }}>
              {label}
            </option>
          ))}
        </select>

        <label>Reference No. (optional)</label>
        <input className="input" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)}
          style={{ marginBottom: 16 }} />

        <label>Notes (optional)</label>
        <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)}
          style={{ marginBottom: 16 }} />

        {error && (
          <p style={{ color: 'var(--ivgva-danger)', fontSize: 13, marginTop: -8 }}>
            {error}
          </p>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Record Contribution'}</button>
          <button className="btn-outline" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
