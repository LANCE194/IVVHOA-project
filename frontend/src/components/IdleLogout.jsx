import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const ACTIVITY_KEY = 'ivgva_last_activity';
const EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

// Live Attendance is a scanning station: camera scans aren't keyboard/mouse
// activity, so it must never sign itself out mid-event.
export const isScanningPage = (path) => path === '/live' || /^\/sessions\/[^/]+\/live$/.test(path);

export function idleExpired(lastActivity, now, minutes) {
  return minutes > 0 && now - lastActivity > minutes * 60_000;
}

// Signs out after `session_timeout_minutes` (Settings) without activity.
// Activity is shared across tabs through localStorage.
export default function IdleLogout() {
  const { user, logout, setNotice } = useAuth();
  const { pathname } = useLocation();

  useEffect(() => {
    if (!user) return undefined;
    let minutes = 30;
    let cancelled = false;
    api.getSettings()
      .then(({ settings }) => { if (!cancelled) minutes = Number(settings.session_timeout_minutes ?? 30) || 0; })
      .catch(() => {});

    const touch = () => localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
    touch();
    let lastWrite = 0;
    const onActivity = () => {
      const now = Date.now();
      if (now - lastWrite > 5000) { lastWrite = now; touch(); }
    };
    EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));

    const timer = setInterval(() => {
      if (isScanningPage(window.location.pathname)) return touch();
      const last = Number(localStorage.getItem(ACTIVITY_KEY)) || Date.now();
      if (idleExpired(last, Date.now(), minutes)) {
        logout();
        setNotice(`You were signed out after ${minutes} minutes of inactivity.`);
      }
    }, 30_000);

    return () => {
      cancelled = true;
      clearInterval(timer);
      EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
    };
  }, [user?.id, logout, setNotice]);

  // Navigating counts as activity.
  useEffect(() => {
    if (user) localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
  }, [pathname, user]);

  return null;
}
