import React, { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import CalendarWidget from '../../components/CalendarWidget.jsx';

export default function MyCalendar() {
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.myCalendar().then((d) => setSessions(d.sessions)).catch((e) => setError(e.message));
  }, []);

  return (
    <div style={{ padding: 24, maxWidth: 600, margin: '0 auto' }}>
      <h1>Upcoming Sessions</h1>
      {error && <p style={{ color: 'var(--ivgva-red)' }}>{error}</p>}
      <CalendarWidget sessions={sessions} />
    </div>
  );
}