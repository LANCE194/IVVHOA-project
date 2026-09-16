import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { isAdmin } from '../utils/permissions.js';

/* ---------- palette ----------
   Hex values mirror the CSS custom properties in theme.css.
   Kept as literal hex (not var(--x)) here because several spots below
   append an alpha suffix like `${COLOR}1f` to make a tinted background —
   that trick only works on real hex strings, not on var() references. */

const ACCENT = '#E37F1C';   // --ivgva-purple (orange, rope)
const MAGENTA = '#CE261E';  // --ivgva-magenta (red)
const AMBER = '#F5E711';    // --ivgva-warning / --ivgva-orange (yellow, sun)
const BLUE = '#177FE1';     // --ivgva-blue / --ivgva-info (river/sky)
const SUCCESS = '#0A9D23';  // --ivgva-success (green, hills)
const MUTED = '#B3A68F';    // --ivgva-muted
const BRAND_GRADIENT = 'linear-gradient(180deg, #177FE1 0%, #0A9D23 40%, #E37F1C 75%, #F5E711 100%)';

/* ---------- small inline icons (no new deps) ---------- */

const Icon = {
  Sessions: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M3 9h18M8 2v4M16 2v4" strokeLinecap="round" />
    </svg>
  ),
  Open: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Upcoming: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Completed: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Calendar: (p) => (
    <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" strokeLinecap="round" />
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" strokeLinecap="round" />
    </svg>
  ),
  Archive: (p) => (
    <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}>
      <rect x="3" y="4" width="18" height="5" rx="1" />
      <path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" strokeLinecap="round" />
    </svg>
  ),
  Plus: (p) => (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <path d="M12 5v14M5 12h14" strokeLinecap="round" />
    </svg>
  ),
  Members: (p) => (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 8.2a3 3 0 1 1 3.6 2.94M21.5 19.6c0-2.9-2.1-5-4.9-5.6" strokeLinecap="round" />
    </svg>
  ),
  Reports: (p) => (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <path d="M4 20V10M11 20V4M18 20v-7" strokeLinecap="round" />
    </svg>
  ),
};

/* ---------- helpers ---------- */

const monthLabel = (d) => d.toLocaleDateString(undefined, { month: 'short' });

function buildMonthlyBuckets(sessions) {
  const now = new Date();
  const buckets = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: monthLabel(d), count: 0 });
  }
  const byKey = Object.fromEntries(buckets.map((b) => [b.key, b]));
  sessions.forEach((s) => {
    const d = new Date(s.scheduled_start);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (byKey[key]) byKey[key].count += 1;
  });
  return buckets;
}

/* ---------- reusable empty state ---------- */

function EmptyState({ icon, title, subtitle, actionTo, actionLabel, color = ACCENT }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      textAlign: 'center', padding: '40px 24px', minHeight: 220, color: MUTED,
    }}>
      <div style={{
        width: 64, height: 64, borderRadius: '50%', background: `${color}22`,
        display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14,
        color,
      }}>
        {icon}
      </div>
      <p style={{ margin: 0, fontWeight: 600, color: 'var(--ivgva-navy)', fontSize: 15 }}>{title}</p>
      {subtitle && <p style={{ margin: '6px 0 0', fontSize: 13, maxWidth: 280 }}>{subtitle}</p>}
      {actionTo && (
        <Link to={actionTo} className="btn-outline" style={{ textDecoration: 'none', marginTop: 16, padding: '8px 16px', fontSize: 13, borderColor: `${color}66`, color }}>
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    const load = () => {
      api.listSessions().then((d) => setSessions(d.sessions)).catch((e) => setError(e.message));
    };
    load();
    const interval = setInterval(load, 30_000);
    window.addEventListener('focus', load);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', load);
    };
  }, []);

  const openSession = sessions.find((s) => s.status === 'open');

  const now = new Date();
  const stats = {
    total: sessions.length,
    open: sessions.filter((s) => s.status === 'open').length,
    upcoming: sessions.filter((s) => s.status !== 'open' && s.status !== 'completed' && new Date(s.scheduled_start) > now).length,
    completed: sessions.filter((s) => s.status === 'completed' || (s.status !== 'open' && new Date(s.scheduled_start) <= now)).length,
  };

  const statCards = [
    { label: 'Total Events', value: stats.total, color: ACCENT, icon: Icon.Sessions },
    { label: 'Open Now', value: stats.open, color: SUCCESS, icon: Icon.Open },
    { label: 'Upcoming', value: stats.upcoming, color: BLUE, icon: Icon.Upcoming },
    { label: 'Completed', value: stats.completed, color: MAGENTA, icon: Icon.Completed },
  ];

  const isPast = (s) => s.status === 'completed' || (s.status !== 'open' && new Date(s.scheduled_start) <= now);

  const upcomingSessions = sessions
    .filter((s) => !isPast(s))
    .sort((a, b) => new Date(a.scheduled_start) - new Date(b.scheduled_start));

  const historySessions = sessions
    .filter(isPast)
    .sort((a, b) => new Date(b.scheduled_start) - new Date(a.scheduled_start));

  const recentActivity = [...sessions]
    .sort((a, b) => new Date(b.scheduled_start) - new Date(a.scheduled_start))
    .slice(0, 5);

  const statusBadge = (s) => {
    if (s.status === 'open') return { label: 'Open', className: 'badge-success' };
    if (isPast(s)) return { label: 'Completed', className: 'badge-default' };
    return { label: 'Upcoming', className: 'badge-info' };
  };

  const monthlyBuckets = buildMonthlyBuckets(sessions);
  const maxCount = Math.max(1, ...monthlyBuckets.map((b) => b.count));

  return (
    <div style={{ padding: '24px 32px 64px', maxWidth: 1240, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0 }}>Dashboard</h1>
        </div>
      </div>

      {error && <p style={{ color: 'var(--ivgva-danger)' }}>{error}</p>}

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 14,
        marginBottom: 24,
      }}>
        {statCards.map((stat) => (
          <div key={stat.label} className="card-subtle" style={{
            padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 16,
            borderTop: `3px solid ${stat.color}`,
            background: `linear-gradient(180deg, ${stat.color}1f, var(--ivgva-panel) 65%)`,
          }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: `${stat.color}26`, color: stat.color,
            }}>
              <stat.icon />
            </div>
            <div>
              <p style={{ margin: 0, fontSize: 13, color: MUTED }}>{stat.label}</p>
              <p style={{ margin: '2px 0 0', fontSize: 28, fontWeight: 650, color: stat.color, fontFamily: 'var(--font-display)' }}>
                {stat.value}
              </p>
            </div>
          </div>
        ))}
      </div>

      {openSession ? (
        <div className="card" style={{
          marginBottom: 24,
          border: `1px solid ${SUCCESS}55`,
          background: `linear-gradient(135deg, ${SUCCESS}22, var(--ivgva-panel) 70%)`,
        }}>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: SUCCESS, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: SUCCESS, display: 'inline-block', boxShadow: `0 0 8px ${SUCCESS}` }} />
            Currently open
          </p>
          <h3 style={{ margin: '4px 0 12px' }}>{openSession.name}</h3>
          <Link to={`/sessions/${openSession.id}/live`} className="btn" style={{ textDecoration: 'none', background: SUCCESS, boxShadow: `0 8px 20px ${SUCCESS}40` }}>
            Go to Live Attendance →
          </Link>
        </div>
      ) : (
        user?.role !== 'treasurer' && (
        <div className="card" style={{
          marginBottom: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 16, flexWrap: 'wrap', padding: '18px 22px',
          border: `1px solid ${AMBER}55`,
          background: `linear-gradient(135deg, ${AMBER}22, var(--ivgva-panel) 70%)`,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{
              width: 40, height: 40, borderRadius: 10, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: `${AMBER}26`, color: AMBER,
            }}>
              <Icon.Open />
            </div>
            <div>
              <p style={{ margin: 0, fontWeight: 600, color: 'var(--ivgva-navy)' }}>No event is currently open</p>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: MUTED }}>
                Start an event to begin tracking attendance in real time.
              </p>
            </div>
          </div>
        </div>
        )
      )}

      <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ flex: '2 1 560px', minWidth: 0 }}>
          <h3>Upcoming Events</h3>
          <div className="card" style={{ padding: 0, marginBottom: 20 }}>
            {upcomingSessions.length === 0 ? (
              <EmptyState
                icon={<Icon.Calendar />}
                title="Nothing scheduled yet"
                subtitle="Events you create will show up here as soon as they're on the calendar."
                actionTo={admin ? '/sessions' : undefined}
                actionLabel={admin ? '+ Schedule an event' : undefined}
              />
            ) : (
              upcomingSessions.map((s) => (
                <div key={s.id} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '14px 16px', borderBottom: '1px solid var(--ivgva-border)',
                  borderLeft: `3px solid ${ACCENT}`,
                }}>
                  <div>
                    <strong>{s.name}</strong>
                    <p style={{ margin: '2px 0 0', fontSize: 13, color: MUTED }}>
                      {new Date(s.scheduled_start).toLocaleDateString()}
                    </p>
                  </div>
                  <Link to={`/sessions/${s.id}/manage`} style={{ fontSize: 13, color: ACCENT, fontWeight: 600 }}>Manage →</Link>
                </div>
              ))
            )}
          </div>

          <h3>History</h3>
          <div className="card" style={{ padding: 0, marginBottom: 20 }}>
            {historySessions.length === 0 ? (
              <EmptyState
                icon={<Icon.Archive />}
                title="No past events yet"
                subtitle="Completed events and their attendance records will be archived here."
                color={MUTED}
              />
            ) : (
              historySessions.map((s) => (
                <div key={s.id} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '14px 16px', borderBottom: '1px solid var(--ivgva-border)',
                  borderLeft: '3px solid var(--ivgva-border)',
                }}>
                  <div>
                    <strong>{s.name}</strong>
                    <p style={{ margin: '2px 0 0', fontSize: 13, color: MUTED }}>
                      {new Date(s.scheduled_start).toLocaleDateString()}
                    </p>
                  </div>
                  <Link to={`/sessions/${s.id}/manage`} style={{ fontSize: 13, color: MUTED }}>View →</Link>
                </div>
              ))
            )}
          </div>

          <h3>Attendance Overview</h3>
          <div className="card" style={{ padding: '20px 22px' }}>
            <p style={{ margin: '0 0 18px', fontSize: 13, color: MUTED }}>
              Events created per month, last 6 months
            </p>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 18, height: 140 }}>
              {monthlyBuckets.map((b) => (
                <div key={b.key} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ivgva-navy)', marginBottom: 6 }}>
                    {b.count > 0 ? b.count : ''}
                  </span>
                  <div style={{
                    width: '100%',
                    maxWidth: 40,
                    height: `${Math.max(6, (b.count / maxCount) * 100)}px`,
                    borderRadius: 6,
                    background: b.count > 0 ? BRAND_GRADIENT : 'var(--ivgva-border)',
                    boxShadow: b.count > 0 ? `0 4px 14px ${ACCENT}40` : 'none',
                    transition: 'height 0.2s ease',
                  }} />
                  <span style={{ fontSize: 12, color: MUTED, marginTop: 8 }}>{b.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div style={{ flex: '1 1 300px', minWidth: 260 }}>
          <h3>Recent Activity</h3>
          <div className="card" style={{ padding: 0, marginBottom: 20 }}>
            {recentActivity.length === 0 ? (
              <EmptyState
                icon={<Icon.Sessions />}
                title="No activity yet"
                subtitle="Event updates will appear here once things get moving."
                color={BLUE}
              />
            ) : (
              recentActivity.map((s) => {
                const badge = statusBadge(s);
                const barColor = badge.className === 'badge-success'
                  ? SUCCESS
                  : badge.className === 'badge-info'
                    ? BLUE
                    : 'var(--ivgva-border)';
                return (
                  <div key={s.id} style={{
                    padding: '12px 16px', borderBottom: '1px solid var(--ivgva-border)',
                    borderLeft: `3px solid ${barColor}`,
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <strong style={{ fontSize: 14 }}>{s.name}</strong>
                      <span className={`badge ${badge.className}`}>{badge.label}</span>
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: 12, color: MUTED }}>
                      {new Date(s.scheduled_start).toLocaleDateString()}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          <h3>Quick Actions</h3>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
            {admin && (
              <Link to="/sessions/create" className="btn-outline" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, borderColor: `${ACCENT}55` }}>
                <span style={{ width: 26, height: 26, borderRadius: 8, background: `${ACCENT}26`, color: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon.Plus />
                </span>
                New Event
              </Link>
            )}
            <Link to="/members" className="btn-outline" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, borderColor: `${BLUE}55` }}>
              <span style={{ width: 26, height: 26, borderRadius: 8, background: `${BLUE}26`, color: BLUE, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon.Members />
              </span>
              Manage Members
            </Link>
            <Link to="/reports" className="btn-outline" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, borderColor: `${MAGENTA}55` }}>
              <span style={{ width: 26, height: 26, borderRadius: 8, background: `${MAGENTA}26`, color: MAGENTA, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon.Reports />
              </span>
              View Reports
            </Link>
          </div>

          <h3>At a Glance</h3>
          <div className="card" style={{
            padding: '16px 18px', fontSize: 13, color: MUTED, lineHeight: 1.7,
            background: `linear-gradient(135deg, ${ACCENT}1f, var(--ivgva-panel) 70%)`,
            border: `1px solid ${ACCENT}40`,
          }}>
            <p style={{ margin: 0 }}>
              <strong style={{ color: ACCENT }}>{stats.total}</strong> event{stats.total === 1 ? '' : 's'} tracked in total,{' '}
              <strong style={{ color: MAGENTA }}>{stats.completed}</strong> completed so far.
            </p>
            {openSession && (
              <p style={{ margin: '6px 0 0' }}>
                <strong style={{ color: SUCCESS }}>{openSession.name}</strong> is live right now — head to Live Attendance to check in members.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}