import React from 'react';

export default function SessionHeader({ session }) {
  if (!session) return null;
  const statusColor = {
    pending: 'var(--ivgva-gray)',
    open: 'var(--ivgva-success)',
    closed: 'var(--ivgva-danger)'
  }[session.status];

  return (
    <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
      <div>
        <h2 style={{ margin: 0 }}>{session.name}</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--ivgva-gray)', fontSize: 13, fontFamily: 'var(--font-body)' }}>
          {new Date(session.scheduled_start).toLocaleDateString()}
        </p>
      </div>
      <span
        className="badge"
        style={{ background: statusColor, color: 'var(--ivgva-white)', textTransform: 'uppercase', borderRadius: 'var(--ivgva-radius-sm)' }}
      >
        {session.status}
      </span>
    </div>
  );
}