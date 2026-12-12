import React from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useMessengerUnread } from '../hooks/useMessengerUnread.js';
import logo from '../assets/village-removebg-preview.png';

/* Crisp Inline SVG Icons for Member Passbook Portal */
const MemberIcons = {
  Home: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  ),
  Chat: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  ),
  Attendance: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  ),
  QrPass: () => (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3z" />
      <path d="M18 18h3v3h-3z" />
      <path d="M14 18h3v3h-3z" />
      <path d="M18 14h3v3h-3z" />
    </svg>
  ),
  Penalties: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  ),
  Calendar: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  ),
  Payments: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
      <line x1="1" y1="10" x2="23" y2="10" />
    </svg>
  ),
  LogOut: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  )
};

const MEMBER_NAV_ITEMS = [
  { to: '/my-home', label: 'Home', icon: MemberIcons.Home },
  { to: '/my-attendance', label: 'Attendance', icon: MemberIcons.Attendance },
  { to: '/my-messages', label: 'Chat', icon: MemberIcons.Chat, unread: true },
  { to: '/my-qr', label: 'QR Pass', icon: MemberIcons.QrPass, highlight: true },
  { to: '/my-penalties', label: 'Penalties', icon: MemberIcons.Penalties },
  { to: '/my-calendar', label: 'Calendar', icon: MemberIcons.Calendar },
  { to: '/my-payments', label: 'Payments', icon: MemberIcons.Payments }
];

export default function MemberLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const unread = useMessengerUnread();
  const isQrPage = location.pathname === '/my-qr';
  const isMessages = location.pathname.startsWith('/my-messages');

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      minHeight: '100vh',
      background: 'var(--ivgva-bg-3)',
      color: 'var(--ivgva-navy)',
      paddingBottom: 'calc(var(--bottom-nav-height) + 16px)'
    }}>
      {/* Styles for Member Passbook & Sticky Bottom Bar */}
      <style>{`
        .member-header {
          background: var(--ivgva-panel);
          border-bottom: 1px solid var(--ivgva-border);
          padding: 12px 20px;
          padding-top: max(12px, env(safe-area-inset-top, 0px));
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          position: sticky;
          top: 0;
          z-index: 30;
          box-shadow: var(--ivgva-shadow-card);
        }

        .member-bottom-nav {
          position: fixed;
          bottom: 0;
          left: 0;
          right: 0;
          height: calc(var(--bottom-nav-height) + env(safe-area-inset-bottom, 0px));
          background: rgba(36, 31, 23, 0.95);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border-top: 1px solid var(--ivgva-border-strong);
          display: flex;
          align-items: center;
          justify-content: space-around;
          padding: 4px 8px env(safe-area-inset-bottom, 4px);
          z-index: 50;
          box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.4);
        }

        .member-tab-link {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          flex: 1;
          height: 100%;
          color: var(--ivgva-gray);
          text-decoration: none;
          font-family: var(--font-display);
          font-size: 11px;
          font-weight: 600;
          transition: all 0.2s ease;
          border-radius: var(--ivgva-radius-md);
          position: relative;
          min-width: 0;
        }
        .member-tab-link > span:last-child {
          max-width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .member-tab-link:hover {
          color: var(--ivgva-navy);
        }

        .member-tab-link.active {
          color: var(--ivgva-white);
          font-weight: 700;
        }

        .member-tab-link.active .tab-icon-wrapper {
          background: var(--ivgva-purple);
          color: #fff;
          transform: translateY(-2px);
          box-shadow: 0 4px 12px rgba(227, 127, 28, 0.4);
        }

        .member-tab-link.qr-highlight .tab-icon-wrapper {
          background: var(--ivgva-gradient-brand);
          color: #fff;
          box-shadow: var(--ivgva-shadow-glow-purple);
        }

        .tab-unread {
          position: absolute;
          top: 2px;
          right: calc(50% - 24px);
          min-width: 17px;
          height: 17px;
          padding: 0 4px;
          border-radius: 999px;
          background: var(--ivgva-magenta);
          color: #fff;
          font-size: 10px;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        /* Tablets and computers: keep the tabs together in the middle. */
        @media (min-width: 900px) {
          .member-bottom-nav { padding-left: max(8px, calc((100% - 760px) / 2)); padding-right: max(8px, calc((100% - 760px) / 2)); }
        }

        @media (max-width: 480px) {
          .member-header { padding-left: 12px; padding-right: 12px; }
          .member-tab-link { font-size: 9.5px; gap: 2px; }
          .tab-icon-wrapper { width: 30px !important; height: 30px !important; }
          .member-bottom-nav { padding: 4px 2px max(4px, env(safe-area-inset-bottom, 0px)); }
        }
        @media (max-width: 360px) {
          .member-header-brand-text { display: none; }
          .member-tab-link { font-size: 8.5px; }
          .tab-icon-wrapper { width: 28px !important; height: 28px !important; }
        }

        .tab-icon-wrapper {
          width: 34px;
          height: 34px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: var(--ivgva-panel-muted);
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        }
      `}</style>

      {/* Header Bar */}
      <header className="member-header">
        <Link to="/my-home" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none', flexShrink: 0 }}>
          <img src={logo} alt="IVVHOA Logo" style={{ width: 36, height: 36, objectFit: 'contain' }} />
          <div className="member-header-brand-text">
            <div style={{
              fontFamily: 'var(--font-display)',
              fontSize: 16,
              fontWeight: 800,
              background: 'var(--ivgva-gradient-brand)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              lineHeight: 1.1
            }}>
              IVVHOA
            </div>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--ivgva-gray)', letterSpacing: '0.5px' }}>
              MEMBER PASSBOOK
            </div>
          </div>
        </Link>

        {/* Member Profile Tag & Logout */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div style={{
            minWidth: 0,
            background: 'var(--ivgva-panel-muted)',
            border: '1px solid var(--ivgva-border)',
            padding: '4px 10px',
            borderRadius: 'var(--ivgva-radius-pill)',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}>
            <div style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: '#0A9D23',
              boxShadow: '0 0 6px #0A9D23',
              flexShrink: 0
            }} />
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ivgva-navy)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user?.fullName || user?.username || user?.email?.split('@')[0]}
            </span>
          </div>

          <button
            onClick={handleLogout}
            className="btn-outline"
            style={{ padding: '6px 10px', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4, width: 'auto', flexShrink: 0 }}
            title="Log Out"
          >
            <MemberIcons.LogOut />
          </button>
        </div>
      </header>

      {/* Member Pass Quick Action Voucher (Shown when not already on /my-qr) */}
      {!isQrPage && !isMessages && (
        <div style={{
          padding: '12px 16px',
          background: 'linear-gradient(135deg, rgba(23, 127, 225, 0.15) 0%, rgba(227, 127, 28, 0.15) 100%)',
          borderBottom: '1px solid var(--ivgva-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 220px', minWidth: 0 }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 'var(--ivgva-radius-md)',
              background: 'var(--ivgva-gradient-brand)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
            }}>
              <MemberIcons.QrPass />
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ivgva-navy)' }}>
                Attending a Community Meeting?
              </div>
              <div style={{ fontSize: 11, color: 'var(--ivgva-gray)' }}>
                Tap to display your personal QR Pass for instant check-in
              </div>
            </div>
          </div>

          <Link
            to="/my-qr"
            className="btn"
            style={{
              padding: '8px 14px',
              fontSize: 12,
              fontWeight: 700,
              textDecoration: 'none',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            Show Pass
          </Link>
        </div>
      )}

      {/* Main Member Page Content */}
      <main style={{
        flex: 1,
        padding: isMessages ? '10px 10px 0' : '20px 16px',
        maxWidth: isMessages ? 1200 : 800,
        width: '100%',
        margin: '0 auto',
        '--msgr-offset': 'calc(61px + var(--bottom-nav-height) + 26px)'
      }}>
        <Outlet />
      </main>

      {/* Sticky Bottom Navigation Bar for Smartphone / Responsive Viewports */}
      <nav className="member-bottom-nav">
        {MEMBER_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname.startsWith(item.to);

          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={`member-tab-link${isActive ? ' active' : ''}${item.highlight ? ' qr-highlight' : ''}`}
            >
              <div className="tab-icon-wrapper">
                <Icon />
              </div>
              {item.unread && unread > 0 && <span className="tab-unread">{unread > 99 ? '99+' : unread}</span>}
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}