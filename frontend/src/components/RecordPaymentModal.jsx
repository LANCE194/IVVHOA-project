import React, { useState, useEffect } from 'react';
import { api } from '../api/client.js';

export default function RecordPaymentModal({ onClose, onSubmit }) {
  const [members, setMembers] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [memberId, setMemberId] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [unpaidPenalties, setUnpaidPenalties] = useState([]);
  const [selectedPenalty, setSelectedPenalty] = useState(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [referenceNo, setReferenceNo] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loadingPenalties, setLoadingPenalties] = useState(false);

  useEffect(() => {
    api.listMembers().then((d) => setMembers(d.members || [])).catch((e) => setError(e.message));
    api.listSessions().then((d) => setSessions(d.sessions || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!memberId) {
      setUnpaidPenalties([]);
      setSelectedPenalty(null);
      return;
    }
    setLoadingPenalties(true);
    setSelectedPenalty(null);
    setAmount('');
    api.memberUnpaidPenalties(memberId)
      .then((d) => {
        const penalties = d.penalties || [];
        setUnpaidPenalties(penalties);
        if (penalties.length === 1) {
          setSelectedPenalty(penalties[0]);
          setAmount(String(penalties[0].amount - (penalties[0].amount_paid || 0)));
        }
      })
      .catch(() => setUnpaidPenalties([]))
      .finally(() => setLoadingPenalties(false));
  }, [memberId]);

  const filteredPenalties = sessionId
    ? unpaidPenalties.filter((p) => p.session_id === sessionId)
    : unpaidPenalties;

  const totalUnpaid = filteredPenalties.reduce((sum, p) => sum + (p.amount - (p.amount_paid || 0)), 0);

  useEffect(() => {
    if (selectedPenalty) {
      const remaining = selectedPenalty.amount - (selectedPenalty.amount_paid || 0);
      setAmount(String(remaining));
    }
  }, [selectedPenalty]);

  const remaining = selectedPenalty
    ? Math.max(selectedPenalty.amount - (selectedPenalty.amount_paid || 0), 0)
    : 0;

  function handleMemberChange(e) {
    setMemberId(e.target.value);
    setSelectedPenalty(null);
    setAmount('');
  }

  function handleSessionChange(e) {
    setSessionId(e.target.value);
    setSelectedPenalty(null);
    setAmount('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onSubmit(selectedPenalty.id, {
        amount: Number(amount),
        method,
        referenceNo: referenceNo || null,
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
      <form onSubmit={handleSubmit} className="card-elevated" style={{ width: 420, maxHeight: '90vh', overflowY: 'auto' }}>
        <h3 style={{ marginTop: 0, marginBottom: 4, fontSize: 20 }}>Record Penalty Payment</h3>
        <p style={{ fontSize: 13, color: 'var(--ivgva-gray)', marginTop: 0, marginBottom: 16 }}>
          Record a payment for a member's penalty.
        </p>

        <label>Member *</label>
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

        <label>Event (optional filter)</label>
        <select
          className="input"
          value={sessionId}
          onChange={handleSessionChange}
          style={{ marginBottom: 16 }}
        >
          <option value="" style={{ backgroundColor: '#241b13', color: '#f1e7d8' }}>All events</option>
          {sessions.map((s) => (
            <option key={s.id} value={s.id} style={{ backgroundColor: '#241b13', color: '#f1e7d8' }}>
              {s.name}
            </option>
          ))}
        </select>

        {memberId && (
          <div style={{
            background: 'var(--ivgva-surface, #2a2017)',
            border: '1px solid var(--ivgva-border, #3d3225)',
            borderRadius: 8,
            padding: '12px 14px',
            marginBottom: 16,
            fontSize: 13
          }}>
            <p style={{ margin: '0 0 8px', fontWeight: 600, fontSize: 13 }}>Unpaid Penalties</p>
            {loadingPenalties ? (
              <p style={{ margin: 0, color: 'var(--ivgva-muted)' }}>Loading…</p>
            ) : filteredPenalties.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--ivgva-muted)' }}>No unpaid penalties found.</p>
            ) : (
              <>
                <div style={{ maxHeight: 160, overflowY: 'auto', marginBottom: 8 }}>
                  {filteredPenalties.map((p) => {
                    const balance = p.amount - (p.amount_paid || 0);
                    return (
                      <label
                        key={p.id}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 8,
                          padding: '6px 8px',
                          borderRadius: 6,
                          cursor: 'pointer',
                          background: selectedPenalty?.id === p.id ? 'rgba(255, 190, 120, 0.1)' : 'transparent',
                          marginBottom: 4,
                        }}
                      >
                        <input
                          type="radio"
                          name="penalty"
                          checked={selectedPenalty?.id === p.id}
                          onChange={() => setSelectedPenalty(p)}
                          style={{ marginTop: 2 }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 500, textTransform: 'capitalize' }}>
                            {p.reason} — {p.session_name || 'No event'}
                          </div>
                          <div style={{ color: 'var(--ivgva-muted)', fontSize: 12 }}>
                            ₱{balance.toLocaleString()} remaining
                            {p.amount_paid > 0 && ` (₱${p.amount_paid.toLocaleString()} paid)`}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
                <div style={{
                  borderTop: '1px solid var(--ivgva-border, #3d3225)',
                  paddingTop: 8,
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 600
                }}>
                  <span>Total Unpaid</span>
                  <span>₱{totalUnpaid.toLocaleString()}</span>
                </div>
              </>
            )}
          </div>
        )}

        {selectedPenalty && (
          <div style={{
            background: 'var(--ivgva-surface, #2a2017)',
            border: '1px solid var(--ivgva-border, #3d3225)',
            borderRadius: 8,
            padding: '12px 14px',
            marginBottom: 16,
            fontSize: 13
          }}>
            <p style={{ margin: '0 0 8px', fontWeight: 600, fontSize: 13 }}>Payment Summary</p>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ color: 'var(--ivgva-muted)' }}>Penalty Amount</span>
              <span style={{ fontWeight: 600 }}>₱{selectedPenalty.amount.toLocaleString()}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ color: 'var(--ivgva-muted)' }}>Already Paid</span>
              <span style={{ fontWeight: 600 }}>₱{(selectedPenalty.amount_paid || 0).toLocaleString()}</span>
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
                color: remaining === 0 ? 'var(--ivgva-success, #22c55e)' : 'var(--ivgva-amber, #f59e0b)'
              }}>
                ₱{remaining.toLocaleString()}
              </span>
            </div>
          </div>
        )}

        {selectedPenalty && (
          <>
            <label>Payment Amount *</label>
            <input
              className="input"
              type="number"
              min={0.01}
              step="0.01"
              max={remaining}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              style={{ marginBottom: 16 }}
            />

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
            <input
              className="input"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              style={{ marginBottom: 16 }}
            />
          </>
        )}

        {error && (
          <p style={{ color: 'var(--ivgva-danger)', fontSize: 13, marginTop: -8 }}>
            {error}
          </p>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" type="submit" disabled={busy || !selectedPenalty}>
            {busy ? 'Saving…' : 'Record Payment'}
          </button>
          <button className="btn-outline" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
