import React, { useState } from 'react';

export default function PaymentModal({ penalty, onClose, onSubmit }) {
  const [amount, setAmount] = useState(penalty.amount - penalty.amount_paid);
  const [method, setMethod] = useState('cash');
  const [referenceNo, setReferenceNo] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onSubmit({ penaltyId: penalty.id, amount: Number(amount), method, referenceNo });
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
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50
    }}>
      <form onSubmit={handleSubmit} className="card-elevated" style={{ width: 360 }}>
        <h3 style={{ marginTop: 0, marginBottom: 4, fontSize: 20 }}>Record Payment</h3>
        <p style={{ fontSize: 13, color: 'var(--ivgva-gray)', marginTop: 0, marginBottom: 16, fontFamily: 'var(--font-body)' }}>
          Remaining balance: {penalty.amount - penalty.amount_paid}
        </p>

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
            <option
              key={value}
              value={value}
              style={{ backgroundColor: '#241b13', color: '#f1e7d8' }}
            >
              {label}
            </option>
          ))}
        </select>

        <label>Reference No. (optional)</label>
        <input className="input" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)}
          style={{ marginBottom: 16 }} />

        {error && (
          <p style={{ color: 'var(--ivgva-danger)', fontSize: 13, fontFamily: 'var(--font-body)', marginTop: -8 }}>
            {error}
          </p>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Record Payment'}</button>
          <button className="btn-outline" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}