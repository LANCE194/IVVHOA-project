import React, { useState, useEffect } from 'react';

export default function LiveClock() {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const time = now.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const date = now.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="live-clock" style={{
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      padding: '6px 14px',
      borderRadius: 'var(--ivgva-radius-pill)',
      background: 'var(--ivgva-panel-muted)',
      border: '1px solid var(--ivgva-border)',
      fontFamily: 'var(--font-display)',
      userSelect: 'none',
    }}>
      {/* Clock icon */}
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--ivgva-purple)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </svg>

      {/* Time */}
      <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ivgva-navy)', letterSpacing: '0.3px', whiteSpace: 'nowrap' }}>
        {time}
      </span>

      {/* Divider */}
      <span className="live-clock-divider" style={{ width: 1, height: 16, background: 'var(--ivgva-border)' }} />

      {/* Date */}
      <span className="live-clock-date" style={{ fontSize: 12, fontWeight: 600, color: 'var(--ivgva-gray)', whiteSpace: 'nowrap' }}>
        {date}
      </span>
    </div>
  );
}
