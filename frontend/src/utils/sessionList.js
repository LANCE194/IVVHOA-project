export const isPastSession = (session) =>
  session.status === 'completed' ||
  (session.status !== 'open' && new Date(session.scheduled_start) <= new Date());

export function filterSessionsByQuery(sessions, query) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return sessions;
  return sessions.filter((s) => (s.name || '').toLowerCase().includes(trimmed));
}

export function statusLabel(session) {
  if (session.status === 'open') return 'Open';
  if (session.status === 'pending' && !isPastSession(session)) return 'Upcoming';
  return 'Closed';
}

export function statusBadgeInfo(session) {
  if (session.status === 'open') return { label: 'Open', className: 'badge-success' };
  if (session.status === 'pending' && !isPastSession(session)) return { label: 'Upcoming', className: 'badge-info' };
  return { label: 'Closed', className: 'badge-default' };
}

export function groupSessions(sessions) {
  const open = sessions.filter((s) => s.status === 'open');
  const upcoming = sessions
    .filter((s) => !isPastSession(s) && s.status !== 'open')
    .sort((a, b) => new Date(a.scheduled_start) - new Date(b.scheduled_start));
  const past = sessions
    .filter(isPastSession)
    .sort((a, b) => new Date(b.scheduled_start) - new Date(a.scheduled_start));
  return { open, upcoming, past };
}

export function selectLiveTarget(sessions) {
  const { open } = groupSessions(sessions);
  if (open.length === 1) return { kind: 'single', session: open[0] };
  if (open.length > 1) return { kind: 'multiple', sessions: open };
  return { kind: 'none' };
}
