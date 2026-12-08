import React, { useEffect, useState } from 'react';
import { api } from '../../api/client.js';

export default function MyPenalties() {
  const [penalties, setPenalties] = useState([]);
  const [balance, setBalance] = useState(0);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.myPenalties().then((d) => { setPenalties(d.penalties); setBalance(d.balance); })
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div style={{ padding: 24, maxWidth: 800, margin: '0 auto' }}>
      <h1>My Penalties</h1>
      {error && <p style={{ color: 'var(--ivgva-red)' }}>{error}</p>}

      <div className="card" style={{ marginBottom: 20, display: 'flex', alignItems: 'center', gap: 16 }}>
        <div>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-muted)', textTransform: 'uppercase' }}>Outstanding Balance</p>
          <p style={{ margin: '4px 0 0', fontSize: 32, fontWeight: 700, color: balance > 0 ? 'var(--ivgva-red)' : 'var(--ivgva-green-dark)' }}>₱{balance}</p>
        </div>
        {balance > 0 && <p style={{ fontSize: 13, color: 'var(--ivgva-muted)' }}>Please settle with the admin or secretary at the next meeting.</p>}
      </div>

      <div className="card" style={{ padding: 0 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--ivgva-border)' }}>
              <th style={{ padding: '10px 8px' }}>Reason</th>
              <th style={{ padding: '10px 8px' }}>Amount</th>
              <th style={{ padding: '10px 8px' }}>Paid</th>
              <th style={{ padding: '10px 8px' }}>Status</th>
              <th style={{ padding: '10px 8px' }}>Date</th>
            </tr>
          </thead>
          <tbody>
            {penalties.map((p) => (
              <tr key={p.id} style={{ borderBottom: '1px solid var(--ivgva-border)' }}>
                <td style={{ padding: '10px 8px', textTransform: 'capitalize' }}>{p.reason}</td>
                <td style={{ padding: '10px 8px' }}>₱{p.amount}</td>
                <td style={{ padding: '10px 8px' }}>₱{p.amount_paid}</td>
                <td style={{ padding: '10px 8px' }}>
                  <span style={{
                    fontSize: 12, fontWeight: 600, padding: '2px 10px', borderRadius: 999,
                    background: p.status === 'paid' ? 'var(--ivgva-green-light)' : p.status === 'waived' ? '#e8e8e8' : '#f7e1db',
                    color: p.status === 'paid' ? 'var(--ivgva-green-dark)' : p.status === 'waived' ? 'var(--ivgva-muted)' : 'var(--ivgva-red)'
                  }}>{p.status}</span>
                </td>
                <td style={{ padding: '10px 8px', fontSize: 12, color: 'var(--ivgva-muted)' }}>{new Date(p.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
            {penalties.length === 0 && <tr><td colSpan={5} style={{ padding: 16, color: 'var(--ivgva-muted)' }}>No penalties on record.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
