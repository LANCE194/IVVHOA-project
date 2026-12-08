import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import PenaltyBadge from '../../components/PenaltyBadge.jsx';

export default function MemberDashboard() {
  const { user } = useAuth();

  const [attendance, setAttendance] = useState([]);
  const [penalties, setPenalties] = useState([]);
  const [balance, setBalance] = useState(0);
  const [sessions, setSessions] = useState([]);
  const [qr, setQr] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    Promise.allSettled([
      api.myAttendance(),
      api.myPenalties(),
      api.myCalendar(),
      api.myQr()
    ]).then(([attRes, penRes, calRes, qrRes]) => {
      if (cancelled) return;

      if (attRes.status === 'fulfilled') setAttendance(attRes.value.attendance);
      if (penRes.status === 'fulfilled') {
        setPenalties(penRes.value.penalties);
        setBalance(penRes.value.balance);
      }
      if (calRes.status === 'fulfilled') setSessions(calRes.value.sessions);
      if (qrRes.status === 'fulfilled') setQr(qrRes.value.qrCode);

      const firstError = [attRes, penRes, calRes, qrRes].find((r) => r.status === 'rejected');
      if (firstError) setError(firstError.reason?.message || 'Some data failed to load.');
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => { cancelled = true; };
  }, []);

  const attended = attendance.filter((r) => r.status !== 'absent').length;
  const attendanceRate = attendance.length > 0 ? Math.round((attended / attendance.length) * 100) : 0;
  const upcomingSessions = sessions
    .filter((s) => new Date(s.scheduled_start) >= new Date())
    .sort((a, b) => new Date(a.scheduled_start) - new Date(b.scheduled_start))
    .slice(0, 3);
  const recentPenalties = penalties.slice(0, 3);

  if (loading) return <div style={{ padding: 24 }}>Loading…</div>;

  return (
    <div style={{ padding: '8px 0', maxWidth: 960, margin: '0 auto' }}>
      <h1 style={{ marginBottom: 4 }}>
        Welcome{user?.fullName ? `, ${user.fullName}` : ''}
      </h1>
      <p style={{ color: 'var(--ivgva-muted)', fontSize: 14, marginTop: 0 }}>
        {user?.username || user?.email}
      </p>

      {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}

      {/* Stat cards */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <div className="card" style={{ flex: '1 1 200px', textAlign: 'center' }}>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-muted)', textTransform: 'uppercase' }}>Attendance Rate</p>
          <p style={{ margin: '4px 0 0', fontSize: 28, fontWeight: 700, color: 'var(--ivgva-green-dark)' }}>{attendanceRate}%</p>
        </div>
        <div className="card" style={{ flex: '1 1 200px', textAlign: 'center' }}>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-muted)', textTransform: 'uppercase' }}>Sessions Logged</p>
          <p style={{ margin: '4px 0 0', fontSize: 28, fontWeight: 700, color: 'var(--ivgva-green-dark)' }}>{attendance.length}</p>
        </div>
        <div className="card" style={{ flex: '1 1 200px', textAlign: 'center' }}>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-muted)', textTransform: 'uppercase' }}>Outstanding Balance</p>
          <p style={{ margin: '4px 0 0', fontSize: 28, fontWeight: 700, color: balance > 0 ? 'var(--ivgva-red)' : 'var(--ivgva-green-dark)' }}>₱{balance}</p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <div className="card" style={{ flex: '2 1 380px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Upcoming Sessions</h3>
            <Link to="/my-calendar" style={{ fontSize: 13, color: 'var(--ivgva-purple)' }}>View calendar →</Link>
          </div>
          {upcomingSessions.length === 0 && (
            <p style={{ color: 'var(--ivgva-muted)', fontSize: 13, marginBottom: 0 }}>No upcoming sessions scheduled.</p>
          )}
          {upcomingSessions.map((s) => (
            <div key={s.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--ivgva-border)' }}>
              <strong style={{ fontSize: 14 }}>{s.name}</strong>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ivgva-muted)' }}>
                {new Date(s.scheduled_start).toLocaleString()}
              </p>
            </div>
          ))}
        </div>

        {/* QR quick access */}
        <div className="card" style={{ flex: '1 1 220px', textAlign: 'center' }}>
          <h3 style={{ marginTop: 0 }}>My QR Code</h3>
          {qr ? (
            <>
              <p style={{ fontSize: 12, color: 'var(--ivgva-muted)' }}>{qr.code_value}</p>
              <Link to="/my-qr" className="btn" style={{ display: 'inline-block', textDecoration: 'none' }}>
                View / Print
              </Link>
            </>
          ) : (
            <p style={{ fontSize: 13, color: 'var(--ivgva-muted)' }}>Not generated yet. Contact the admin.</p>
          )}
        </div>
      </div>

      {/* Recent penalties */}
      <div className="card" style={{ marginTop: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>Recent Penalties</h3>
          <Link to="/my-penalties" style={{ fontSize: 13, color: 'var(--ivgva-purple)' }}>View all →</Link>
        </div>
        {recentPenalties.length === 0 ? (
          <p style={{ color: 'var(--ivgva-muted)', fontSize: 13, marginBottom: 0 }}>No penalties on record.</p>
        ) : (
          recentPenalties.map((p) => (
            <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--ivgva-border)', fontSize: 14 }}>
              <span style={{ textTransform: 'capitalize' }}>{p.reason}</span>
              <span>₱{p.amount}</span>
              <PenaltyBadge status={p.status} />
            </div>
          ))
        )}
      </div>

      {/* Quick actions */}
      <div style={{ display: 'flex', gap: 10, marginTop: 20, flexWrap: 'wrap' }}>
        <Link to="/my-messages" className="btn" style={{ textDecoration: 'none' }}>Messages</Link>
        <Link to="/my-attendance" className="btn" style={{ textDecoration: 'none' }}>My Attendance</Link>
        <Link to="/my-payments" className="btn" style={{ textDecoration: 'none', background: 'transparent', color: 'var(--ivgva-green-dark)', border: '1px solid var(--ivgva-border)' }}>
          Payment History
        </Link>
      </div>
    </div>
  );
}