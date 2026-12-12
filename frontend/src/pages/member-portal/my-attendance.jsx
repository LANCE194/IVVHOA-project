import React, { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import PenaltyBadge from '../../components/PenaltyBadge.jsx';

export default function MyAttendance() {
  const [records, setRecords] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.myAttendance().then((d) => setRecords(d.attendance)).catch((e) => setError(e.message));
  }, []);

  const attended = records.filter(r => r.status !== 'absent').length;
  const rate = records.length > 0 ? Math.round((attended / records.length) * 100) : 0;

  return (
    <div className="page page-member">
      <h1>My Attendance</h1>
      {error && <p style={{ color: 'var(--ivgva-red)' }}>{error}</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginBottom: 20 }}>
        <div className="card" style={{ textAlign: 'center', padding: '12px 6px' }}>
          <p style={{ margin: 0, fontSize: 11, color: 'var(--ivgva-muted)', textTransform: 'uppercase', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Sessions</p>
          <p style={{ margin: '4px 0 0', fontSize: 'clamp(20px, 6vw, 28px)', fontWeight: 700, color: 'var(--ivgva-green-dark)' }}>{records.length}</p>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '12px 6px' }}>
          <p style={{ margin: 0, fontSize: 11, color: 'var(--ivgva-muted)', textTransform: 'uppercase', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Attended</p>
          <p style={{ margin: '4px 0 0', fontSize: 'clamp(20px, 6vw, 28px)', fontWeight: 700, color: 'var(--ivgva-green-dark)' }}>{attended}</p>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '12px 6px' }}>
          <p style={{ margin: 0, fontSize: 11, color: 'var(--ivgva-muted)', textTransform: 'uppercase', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Rate</p>
          <p style={{ margin: '4px 0 0', fontSize: 'clamp(20px, 6vw, 28px)', fontWeight: 700, color: 'var(--ivgva-green-dark)' }}>{rate}%</p>
        </div>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <table className="table-stack" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--ivgva-border)' }}>
              <th style={{ padding: '10px 8px' }}>Session</th>
              <th style={{ padding: '10px 8px' }}>Date</th>
              <th style={{ padding: '10px 8px' }}>Check In</th>
              <th style={{ padding: '10px 8px' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id} style={{ borderBottom: '1px solid var(--ivgva-border)' }}>
                <td style={{ padding: '10px 8px' }}>{r.session_name}</td>
                <td style={{ padding: '10px 8px' }}>{new Date(r.scheduled_start).toLocaleDateString()}</td>
                <td style={{ padding: '10px 8px' }}>{r.check_in_at ? new Date(r.check_in_at).toLocaleTimeString() : '—'}</td>
                <td style={{ padding: '10px 8px' }}><PenaltyBadge status={r.status} /></td>
              </tr>
            ))}
            {records.length === 0 && <tr><td colSpan={4} style={{ padding: 16, color: 'var(--ivgva-muted)' }}>No attendance records yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
