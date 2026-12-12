import React, { useState, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useMessengerUnread } from '../hooks/useMessengerUnread.js';
import { api } from '../api/client.js';
import { pendingScans, flushScans } from '../utils/offlineScans.js';
import logo from '../assets/village-removebg-preview.png';
import LiveClock from '../components/LiveClock.jsx';

/* Inline SVG Icon Helpers for zero-dependency reliability & crisp visuals */
const Icons = {
  Dashboard: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </svg>
  ),
  LiveScan: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7V5a2 2 0 0 1 2-2h2" />
      <path d="M17 3h2a2 2 0 0 1 2 2v2" />
      <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
      <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
      <rect x="7" y="7" width="10" height="10" rx="1" />
      <line x1="7" y1="12" x2="17" y2="12" />
    </svg>
  ),
  Sessions: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M3 9h18" />
      <path d="M8 2v4" />
      <path d="M16 2v4" />
    </svg>
  ),
  Members: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  Penalties: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2v20" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  ),
  Contributions: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  ),
  Calendar: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  ),
  Analytics: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10" />
      <line x1="12" y1="20" x2="12" y2="4" />
      <line x1="6" y1="20" x2="6" y2="14" />
    </svg>
  ),
  Reports: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  ),
  AuditLog: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 8v4l3 3" />
      <circle cx="12" cy="12" r="9" />
    </svg>
  ),
  Archive: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="21 8 21 21 3 21 3 8" />
      <rect x="1" y="3" width="22" height="5" />
      <line x1="10" y1="12" x2="14" y2="12" />
    </svg>
  ),
  Settings: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  ),
  Users: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  ),
  About: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  ),
  ChevronLeft: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  ),
  ChevronRight: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  ),
  Messages: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  ),
  Menu: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  ),
  Close: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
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

const ROLE_TITLES = { admin: 'President', secretary: 'Secretary', treasurer: 'Treasurer' };

const NAV_SECTIONS = [
  {
    title: 'Operations',
    roles: ['admin', 'secretary', 'treasurer'],
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: Icons.Dashboard },
      { to: '/messages', label: 'Messages', icon: Icons.Messages, unread: true },
      { to: '/live', label: 'Live Attendance', icon: Icons.LiveScan, badge: 'Live', roles: ['admin', 'secretary'], matchPattern: /^\/live$|^\/sessions\/[^/]+\/live$/ },
      { to: '/sessions', label: 'Event Management', icon: Icons.Sessions, roles: ['admin', 'secretary'] }
    ]
  },
  {
    title: 'Management',
    roles: ['admin', 'secretary', 'treasurer'],
    items: [
      { to: '/members', label: 'Members', icon: Icons.Members },
      { to: '/penalties', label: 'Penalties & Fees', icon: Icons.Penalties, roles: ['admin', 'treasurer', 'secretary'] },
      { to: '/contributions', label: 'Contributions', icon: Icons.Contributions, roles: ['admin', 'treasurer', 'secretary'] },
      { to: '/calendar', label: 'Calendar', icon: Icons.Calendar, roles: ['admin', 'secretary'] }
    ]
  },
  {
    title: 'Analytics & Reports',
    roles: ['admin', 'treasurer', 'secretary'],
    items: [
      { to: '/analytics', label: 'Analytics', icon: Icons.Analytics, roles: ['admin', 'treasurer', 'secretary'] },
      { to: '/reports', label: 'Reports', icon: Icons.Reports, roles: ['admin', 'treasurer', 'secretary'] },
      { to: '/audit-log', label: 'Audit Log', icon: Icons.AuditLog, adminOnly: true, roles: ['admin', 'secretary'] },
      { to: '/archive', label: 'Archive', icon: Icons.Archive, adminOnly: true, roles: ['admin', 'secretary', 'treasurer'] }
    ]
  },
  {
    title: 'System',
    roles: ['admin', 'secretary', 'treasurer'],
    items: [
      { to: '/settings', label: 'Settings', icon: Icons.Settings, roles: ['admin', 'secretary', 'treasurer'] },
      { to: '/users', label: 'User Accounts', icon: Icons.Users, adminOnly: true },
      { to: '/about', label: 'About IVVHOA', icon: Icons.About }
    ]
  }
];

// Helper to determine title from path
function getBreadcrumbTitle(pathname) {
  if (pathname === '/dashboard') return 'Executive Dashboard';
  if (pathname.startsWith('/messages')) return 'Messenger';
  if (pathname.startsWith('/members')) return 'Member Directory & Profiles';
  if (/^\/live$|^\/sessions\/[^/]+\/live$/.test(pathname)) return 'Live Attendance';
  if (pathname.startsWith('/qr-viewer')) return 'Live QR Attendance Scanner';
  if (pathname.startsWith('/sessions')) return 'Event Management';
  if (pathname.startsWith('/penalties')) return 'Penalty Engine & Fee Collections';
  if (pathname.startsWith('/contributions')) return 'Contribution Fund';
  if (pathname.startsWith('/calendar')) return 'Event Calendar';
  if (pathname.startsWith('/analytics')) return 'Analytics & Trends';
  if (pathname.startsWith('/reports')) return 'System Reports & Exports';
  if (pathname.startsWith('/audit-log')) return 'System Audit Trail';
  if (pathname.startsWith('/archive')) return 'Historical Records Archive';
  if (pathname.startsWith('/settings')) return 'System Settings & Config';
  if (pathname.startsWith('/users')) return 'User Accounts & Access';
  if (pathname.startsWith('/about')) return 'About IVVHOA AttendTrack';
  return 'IVVHOA Management System';
}

export default function AdminLayout() {
  const { user, logout } = useAuth();

  // QR scans saved on this device while the server was unreachable are sent
  // as soon as it's back, from any page (they also survive restarts/crashes).
  useEffect(() => {
    if (!['admin', 'secretary'].includes(user?.role)) return undefined;
    let busy = false;
    const tryFlush = async () => {
      if (busy || !pendingScans().length || window.location.pathname.startsWith('/live')) return;
      busy = true;
      try { await flushScans(api); } catch { /* still offline: kept for later */ } finally { busy = false; }
    };
    tryFlush();
    const timer = setInterval(tryFlush, 30000);
    window.addEventListener('online', tryFlush);
    return () => { clearInterval(timer); window.removeEventListener('online', tryFlush); };
  }, [user?.role]);
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(() => {
    return localStorage.getItem('ivgva_sidebar_collapsed') === 'true';
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('ivgva_sidebar_collapsed', collapsed);
  }, [collapsed]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const unread = useMessengerUnread();
  const isMessages = location.pathname.startsWith('/messages');
  const isAdmin = user?.role === 'admin';
  const isTreasurer = user?.role === 'treasurer';
  const breadcrumbTitle = getBreadcrumbTitle(location.pathname);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--ivgva-bg-3)', color: 'var(--ivgva-navy)' }}>
      {/* Dynamic CSS styles for Admin Sidebar */}
      <style>{`
        .admin-sidebar {
          width: ${collapsed ? 'var(--sidebar-collapsed-width)' : 'var(--sidebar-width)'};
          transition: width 0.25s cubic-bezier(0.4, 0, 0.2, 1);
          background: var(--ivgva-panel);
          border-right: 1px solid var(--ivgva-border);
          display: flex;
          flex-direction: column;
          position: fixed;
          top: 0;
          bottom: 0;
          left: 0;
          z-index: 40;
          box-shadow: 4px 0 20px rgba(0, 0, 0, 0.3);
        }

        .admin-content-area {
          margin-left: ${collapsed ? 'var(--sidebar-collapsed-width)' : 'var(--sidebar-width)'};
          transition: margin-left 0.25s cubic-bezier(0.4, 0, 0.2, 1);
          flex: 1;
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .nav-item-link {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 14px;
          border-radius: var(--ivgva-radius-md);
          color: var(--ivgva-gray);
          text-decoration: none;
          font-family: var(--font-display);
          font-size: 13px;
          font-weight: 600;
          transition: all 0.2s ease;
          position: relative;
          white-space: nowrap;
        }

        .nav-item-link:hover {
          color: var(--ivgva-navy);
          background: var(--ivgva-panel-hover);
        }

        .nav-item-link.active {
          color: var(--ivgva-navy);
          background: rgba(227, 127, 28, 0.15);
          box-shadow: inset 0 0 0 1px rgba(227, 127, 28, 0.35);
          font-weight: 700;
        }

        .nav-item-link.active::before {
          content: '';
          position: absolute;
          left: 0;
          top: 6px;
          bottom: 6px;
          width: 3px;
          border-radius: 0 3px 3px 0;
          background: var(--ivgva-purple);
          box-shadow: 0 0 8px var(--ivgva-purple);
        }

        @media (max-width: 1024px) {
          .admin-sidebar {
            transform: translateX(${mobileOpen ? '0' : '-100%'});
            width: var(--sidebar-width) !important;
            transition: transform 0.25s ease;
            box-shadow: ${mobileOpen ? '4px 0 20px rgba(0, 0, 0, 0.3)' : 'none'};
          }
          .admin-content-area {
            margin-left: 0 !important;
          }
          .sidebar-overlay {
            display: ${mobileOpen ? 'block' : 'none'};
          }
        }
      `}</style>

      {/* Mobile Backdrop Overlay */}
      <div
        className="sidebar-overlay"
        onClick={() => setMobileOpen(false)}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(3px)',
          zIndex: 35,
          display: mobileOpen ? 'block' : 'none'
        }}
      />

      {/* Sidebar Component */}
      <aside className="admin-sidebar">
        {/* Brand Header */}
        <div style={{
          height: 'var(--topbar-height)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          padding: collapsed ? '0' : '0 18px',
          borderBottom: '1px solid var(--ivgva-border)',
          flexShrink: 0
        }}>
          <Link to="/dashboard" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
            <img src={logo} alt="IVVHOA Logo" style={{ width: 36, height: 36, objectFit: 'contain', flexShrink: 0 }} />
            {!collapsed && (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 16,
                  fontWeight: 800,
                  background: 'var(--ivgva-gradient-brand)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent'
                }}>
                  IVVHOA
                </span>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--ivgva-gray)', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                  AttendTrack
                </span>
              </div>
            )}
          </Link>

         
        </div>

        {/* Navigation Items */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 10px', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {NAV_SECTIONS.map((section, idx) => {
            // Check if section should be visible for user's role
            if (!section.roles.includes(user?.role)) return null;
            
            // Filter section items based on user role
            const visibleItems = section.items.filter(item => {
              // If item has specific roles array, check if user's role is included
              if (item.roles) {
                return item.roles.includes(user?.role);
              }
              // If item has adminOnly flag, only admin can see it
              if (item.adminOnly) {
                return isAdmin;
              }
              // Otherwise, section allows it
              return true;
            });
            if (visibleItems.length === 0) return null;

            return (
              <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {!collapsed && (
                  <div style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: 'var(--ivgva-gray-500)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.8px',
                    padding: '4px 10px',
                    marginBottom: 2
                  }}>
                    {section.title}
                  </div>
                )}
                {visibleItems.map(item => {
                  const Icon = item.icon;
                  const isActive = item.matchPattern
                    ? item.matchPattern.test(location.pathname)
                    : (location.pathname === item.to || (item.to !== '/dashboard' && location.pathname.startsWith(item.to)));

                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={`nav-item-link${isActive ? ' active' : ''}`}
                      title={collapsed ? item.label : undefined}
                      style={{ justifyContent: collapsed ? 'center' : 'flex-start' }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', color: isActive ? 'var(--ivgva-purple)' : 'inherit' }}>
                        <Icon />
                      </span>
                      {!collapsed && (
                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.label}
                        </span>
                      )}
                      {item.unread && unread > 0 && (
                        <span className="nav-unread-badge" style={{
                          fontSize: 10,
                          fontWeight: 800,
                          minWidth: 18,
                          height: 18,
                          padding: '0 5px',
                          borderRadius: 'var(--ivgva-radius-pill)',
                          background: 'var(--ivgva-magenta)',
                          color: '#fff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          position: collapsed ? 'absolute' : 'static',
                          top: 4,
                          right: 6
                        }}>
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                      {!collapsed && item.badge && (
                        <span style={{
                          fontSize: 9,
                          fontWeight: 800,
                          padding: '2px 6px',
                          borderRadius: 'var(--ivgva-radius-pill)',
                          background: 'var(--ivgva-magenta)',
                          color: '#fff'
                        }}>
                          {item.badge}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Collapse Toggle Footer */}
        <div style={{
          padding: '12px',
          borderTop: '1px solid var(--ivgva-border)',
          display: 'flex',
          justifyContent: collapsed ? 'center' : 'flex-end',
          flexShrink: 0
        }}>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="btn-ghost"
            style={{
              padding: 8,
              borderRadius: 'var(--ivgva-radius-md)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ivgva-gray)'
            }}
            title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {collapsed ? <Icons.ChevronRight /> : <Icons.ChevronLeft />}
          </button>
        </div>
      </aside>

      {/* Main Workspace Area */}
      <div className="admin-content-area">
        {/* Top Header Bar */}
        <header className="admin-topbar" style={{
          height: 'var(--topbar-height)',
          background: 'var(--ivgva-panel)',
          borderBottom: '1px solid var(--ivgva-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          position: 'sticky',
          top: 0,
          zIndex: 30,
          boxShadow: 'var(--ivgva-shadow-card)'
        }}>
          <div className="topbar-left" style={{ display: 'flex', alignItems: 'center' }}>
            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              style={{ padding: 8, display: 'none', color: 'var(--ivgva-navy)' }}
              className="btn-ghost mobile-hamburger-btn"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            >
              {mobileOpen ? <Icons.Close /> : <Icons.Menu />}
            </button>

            {/* Breadcrumb Title */}
            <div className="topbar-title">
              <div className="topbar-portal" style={{ fontSize: 11, fontWeight: 600, color: 'var(--ivgva-gray-500)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Officer Portal · {ROLE_TITLES[user?.role] || 'Staff'}
              </div>
              <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--ivgva-navy)' }}>
                {breadcrumbTitle}
              </h2>
            </div>
          </div>

          {/* Quick Controls & User Profile Badge */}
          <div className="topbar-right" style={{ display: 'flex', alignItems: 'center' }}>
            <Link to="/messages" className="btn-ghost" title={unread ? `${unread} unread message(s)` : 'Messages'} style={{ position: 'relative', padding: 8, display: 'flex', alignItems: 'center', color: 'var(--ivgva-navy)', borderRadius: '50%' }}>
              <Icons.Messages />
              {unread > 0 && (
                <span style={{ position: 'absolute', top: 0, right: 0, minWidth: 16, height: 16, padding: '0 4px', borderRadius: 999, background: 'var(--ivgva-magenta)', color: '#fff', fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </Link>
            {(user?.role === 'admin' || user?.role === 'secretary') && (
              <Link to="/live" className="btn topbar-live-btn" style={{ padding: '7px 14px', fontSize: 13, fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Icons.LiveScan />
                <span>Live Attendance</span>
              </Link>
            )}

            <div className="topbar-divider topbar-clock-part" style={{ height: 24, width: 1, background: 'var(--ivgva-border)' }} />

            <div className="topbar-clock-part"><LiveClock /></div>

            <div className="topbar-divider" style={{ height: 24, width: 1, background: 'var(--ivgva-border)' }} />

            {/* User Session Badge */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="topbar-avatar" style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: 'var(--ivgva-gradient-brand)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                color: '#fff',
                fontSize: 14,
                boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
              }}>
                {((user?.fullName || user?.username || user?.email)?.[0] || 'A').toUpperCase()}
              </div>

              <div className="user-text-info">
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ivgva-navy)' }}>
                  {user?.fullName || user?.username || user?.email?.split('@')[0]}
                </span>
                <span style={{ fontSize: 11, color: 'var(--ivgva-purple)', fontWeight: 700 }}>
                  {ROLE_TITLES[user?.role] || user?.role}
                </span>
              </div>

              <button
                onClick={handleLogout}
                className="btn-outline"
                style={{ padding: '6px 10px', fontSize: 12, fontWeight: 700, marginLeft: 6, display: 'flex', alignItems: 'center', gap: 4 }}
                title="Log Out"
              >
                <Icons.LogOut />
                <span className="topbar-logout-text">Logout</span>
              </button>
            </div>
          </div>
        </header>

        {/* Responsive CSS for Topbar Elements */}
        <style>{`
          .admin-topbar { padding: 0 24px; gap: 16px; }
          .topbar-left { gap: 16px; min-width: 0; flex: 1 1 auto; }
          .topbar-title { min-width: 0; }
          .topbar-title > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .topbar-right { gap: 14px; flex-shrink: 0; }
          .admin-topbar .btn, .admin-topbar .btn-outline, .admin-topbar .btn-ghost { width: auto; }
          .user-text-info { display: flex; flex-direction: column; max-width: 160px; }
          .user-text-info > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .admin-main { padding: 24px 24px 40px; }
          .admin-main.is-messages { padding: 16px; --msgr-offset: calc(var(--topbar-height) + 32px); }
          @media (max-width: 1360px) {
            .live-clock-date, .live-clock-divider { display: none !important; }
          }
          @media (max-width: 1180px) {
            .topbar-clock-part { display: none !important; }
          }
          @media (max-width: 1024px) {
            .mobile-hamburger-btn { display: flex !important; }
          }
          @media (max-width: 820px) {
            .user-text-info { display: none; }
            .topbar-live-btn span, .topbar-logout-text { display: none; }
            .topbar-divider { display: none; }
            .admin-topbar { padding: 0 12px; gap: 8px; }
            .topbar-left { gap: 6px; }
            .topbar-right { gap: 8px; }
            .admin-main { padding: 16px 14px 32px; }
            .admin-main.is-messages { padding: 8px; --msgr-offset: calc(var(--topbar-height) + 16px); }
          }
          @media (max-width: 480px) {
            .topbar-avatar, .topbar-portal { display: none !important; }
            .topbar-live-btn { padding: 7px 10px !important; }
            .admin-topbar .btn-outline { margin-left: 0 !important; }
          }
          @media (max-width: 400px) {
            .admin-topbar h2 { font-size: 15px !important; }
            .admin-main { padding: 12px 10px 28px; }
          }
        `}</style>

        {/* Page Content Output */}
        <main className={`admin-main${isMessages ? ' is-messages' : ''}`} style={{
          flex: 1,
          maxWidth: 1600,
          width: '100%',
          margin: '0 auto'
        }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
