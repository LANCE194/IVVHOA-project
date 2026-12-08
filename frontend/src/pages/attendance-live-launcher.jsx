import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { selectLiveTarget, statusBadgeInfo } from '../utils/sessionList.js';

export default function AttendanceLiveLauncher() {
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.listSessions()
      .then((d) => setSessions(d.sessions))
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <div style={{ padding: 24 }}>Unable to load events: {error}</div>;

  if (!sessions) return <div style={{ padding: 24 }}>Loading…</div>;

  const target = selectLiveTarget(sessions);

  if (target.kind === 'single') {
    return <Navigate to={`/sessions/${target.session.id}/live`} replace />;
  }

  return (
    <div style={{ padding: 24, maxWidth: 800, margin: '0 auto' }}>
      <h1>Live Attendance</h1>
      {target.kind === 'none' && (
        <div className="card" style={{ padding: 20 }}>
          <p style={{ margin: '0 0 12px', lineHeight: 1.5 }}>
            No live event is currently open. Open an event to start scanning
            attendance.
          </p>
          <Link to="/sessions" className="btn" style={{ textDecoration: 'none' }}>
            Go to Event Management
          </Link>
        </div>
      )}
      {target.kind === 'multiple' && (
        <>
          <p style={{ color: 'var(--ivgva-muted)', marginTop: 0 }}>
            Multiple events are open. Choose one to start scanning.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {target.sessions.map((s) => {
              const badge = statusBadgeInfo(s);
              return (
                <div key={s.id} className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <div>
                    <strong>{s.name}</strong>
                    <div style={{ fontSize: 13, color: 'var(--ivgva-muted)' }}>
                      {s.scheduled_start ? new Date(s.scheduled_start).toLocaleDateString() : '—'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span className={`badge ${badge.className}`}>{badge.label}</span>
                    <Link to={`/sessions/${s.id}/live`} className="btn" style={{ textDecoration: 'none', whiteSpace: 'nowrap' }}>
                      Go Live
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}