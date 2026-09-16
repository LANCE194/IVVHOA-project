import React from 'react';

export default function CalendarWidget({ sessions = [] }) {
  return (
    <div className="card">
      <h3 style={{ marginTop: 0, marginBottom: 12 }}>Upcoming Events</h3>
      {sessions.length === 0 && (
        <p style={{ color: 'var(--ivgva-gray)', fontSize: 14, fontFamily: 'var(--font-body)', margin: 0 }}>
          No upcoming events.
        </p>
      )}
      {sessions.map((s) => (
        <div key={s.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--ivgva-border)' }}>
          <strong style={{ fontSize: 14, fontFamily: 'var(--font-body)', fontWeight: 600, color: 'var(--ivgva-navy)' }}>
            {s.name}
          </strong>
          <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--ivgva-gray)', fontFamily: 'var(--font-body)' }}>
            {new Date(s.scheduled_start).toLocaleDateString()}
            {s.location ? ` · ${s.location}` : ''}
          </p>
        </div>
      ))}
    </div>
  );
}