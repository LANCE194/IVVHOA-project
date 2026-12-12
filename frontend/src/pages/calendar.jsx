import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import CalendarGrid from '../components/CalendarGrid.jsx';

export default function Calendar() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.listSessions()
      .then(({ sessions }) => setSessions(sessions))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="page page-mid">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <h1>Event Calendar</h1>
      </div>

      {error && <p style={{ color: 'var(--ivgva-red)' }}>{error}</p>}

      <CalendarGrid
        sessions={sessions}
        onSessionClick={(session) => navigate(`/sessions/${session.id}/manage`)}
      />
    </div>
  );
}