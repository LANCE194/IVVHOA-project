import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import SessionHeader from '../components/SessionHeader.jsx';

export default function SessionManage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const { session } = await api.getSession(id);
      setSession(session);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    const interval = setInterval(load, 30_000);
    window.addEventListener('focus', load);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', load);
    };
  }, [id]);

  async function handleOpen() {
    setBusy(true);
    setError(null);
    try {
      await api.openSession(id);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleClose() {
    setBusy(true);
    setError(null);
    try {
      await api.closeSession(id);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!session) return <div style={{ padding: 24 }}>{error || 'Loading…'}</div>;

  return (
    <div style={{ padding: 24, maxWidth: 700, margin: '0 auto' }}>
      <h1>Manage Event</h1>
      <SessionHeader session={session} />

      {error && <p style={{ color: 'var(--ivgva-red)' }}>{error}</p>}

      <div style={{ display: 'flex', gap: 12 }}>
        {session.status === 'pending' && (
          <button className="btn" onClick={handleOpen} disabled={busy}>Open Event</button>
        )}
        {session.status === 'open' && (
          <>
            <button className="btn" onClick={() => navigate(`/sessions/${id}/live`)}>Go to Live Attendance</button>
            <button className="btn-outline" onClick={handleClose} disabled={busy}>Close Event</button>
          </>
        )}
        {session.status === 'closed' && (
          <p style={{ color: 'var(--ivgva-muted)' }}>This event is closed.</p>
        )}
      </div>
    </div>
  );
}