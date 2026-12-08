import React, { useEffect, useState } from 'react';
import { api } from '../../api/client.js';

export default function MyPayments() {
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.myPayments().then((d) => setPayments(d.payments)).catch((e) => setError(e.message));
  }, []);

  return (
    <div style={{ padding: 24, maxWidth: 800, margin: '0 auto' }}>
      <h1>My Payment History</h1>
      {error && <p style={{ color: 'var(--ivgva-red)' }}>{error}</p>}

      <div className="card" style={{ padding: 0 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--ivgva-border)' }}>
              <th style={{ padding: '10px 8px' }}>Amount</th>
              <th style={{ padding: '10px 8px' }}>Method</th>
              <th style={{ padding: '10px 8px' }}>Reference</th>
              <th style={{ padding: '10px 8px' }}>Date</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} style={{ borderBottom: '1px solid var(--ivgva-border)' }}>
                <td style={{ padding: '10px 8px', fontWeight: 600 }}>₱{p.amount}</td>
                <td style={{ padding: '10px 8px', textTransform: 'capitalize' }}>{p.method.replace('_', ' ')}</td>
                <td style={{ padding: '10px 8px' }}>{p.reference_no || '—'}</td>
                <td style={{ padding: '10px 8px' }}>{new Date(p.paid_at).toLocaleString()}</td>
              </tr>
            ))}
            {payments.length === 0 && <tr><td colSpan={4} style={{ padding: 16, color: 'var(--ivgva-muted)' }}>No payments recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
