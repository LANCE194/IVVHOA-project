import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import logo from '../assets/village-removebg-preview.png';

/* Mirrors the palette sampled in dashboard.jsx so the two stay in sync. */
const ACCENT = '#E37F1C';   // --ivgva-purple (orange, rope)
const BRAND_GRADIENT = 'linear-gradient(135deg, #177FE1 0%, #0A9D23 35%, #E37F1C 70%, #F5E711 100%)';

/*
 * Content-aware layout switch: instead of guessing a fixed pixel
 * breakpoint, this measures the *actual* natural width of the nav
 * links + user info for whatever role is logged in, compares it to
 * the space available in the nav bar (total width minus the logo),
 * and only switches to the hamburger menu when it genuinely wouldn't
 * fit. Crucially, it measures the nav bar's own total width (which
 * only changes on real window resize) rather than a sibling element
 * whose size depends on which mode is currently showing — that
 * circular setup causes a resize-observer feedback loop and can
 * freeze mid-toggle with nothing rendered.
 */
function useFitsRow(navRef, logoRef, contentRef, deps = []) {
  const [fits, setFits] = useState(true);

  useLayoutEffect(() => {
    const nav = navRef.current;
    const logoEl = logoRef.current;
    const content = contentRef.current;
    if (!nav || !logoEl || !content) return;

    function check() {
      const style = window.getComputedStyle(nav);
      const paddingLeft = parseFloat(style.paddingLeft) || 0;
      const paddingRight = parseFloat(style.paddingRight) || 0;
      const gap = parseFloat(style.columnGap) || parseFloat(style.gap) || 0;
      const available = nav.clientWidth - paddingLeft - paddingRight - logoEl.offsetWidth - gap;
      const needed = content.scrollWidth;
      setFits(needed <= available);
    }

    check();
    // Only observe the nav bar itself — its size is driven purely by
    // the window/container, not by which internal mode is rendered,
    // so there's no feedback loop.
    const ro = new ResizeObserver(check);
    ro.observe(nav);
    window.addEventListener('resize', check);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', check);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return fits;
}

/* Scoped keyframes + hover/active states that inline styles can't express. */
const NavbarStyles = () => (
  <style>{`
    @keyframes ivgva-gradient-shift {
      0%   { background-position: 0% 50%; }
      50%  { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
    @keyframes ivgva-navbar-drop {
      from { opacity: 0; transform: translateY(-8px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    .ivgva-navbar {
      animation: ivgva-navbar-drop 0.35s ease both;
    }
    .ivgva-logo-gradient {
      background-image: ${BRAND_GRADIENT};
      background-size: 200% 200%;
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      animation: ivgva-gradient-shift 6s ease infinite;
    }
    .ivgva-navlink {
      position: relative;
      transition: color 0.2s ease, background-color 0.2s ease, transform 0.15s ease;
    }
    .ivgva-navlink::after {
      content: '';
      position: absolute;
      left: 12px;
      right: 12px;
      bottom: 2px;
      height: 2px;
      border-radius: 2px;
      background: ${BRAND_GRADIENT};
      transform: scaleX(0);
      transform-origin: center;
      transition: transform 0.25s ease;
    }
    .ivgva-navlink:hover {
      color: var(--ivgva-navy) !important;
      background-color: var(--ivgva-panel-hover);
      transform: translateY(-1px);
    }
    .ivgva-navlink:hover::after,
    .ivgva-navlink.active::after {
      transform: scaleX(1);
    }
    .ivgva-logout-btn {
      transition: transform 0.15s ease, filter 0.15s ease, box-shadow 0.15s ease;
    }
    .ivgva-logout-btn:hover {
      transform: translateY(-1px);
      box-shadow: var(--ivgva-shadow-glow-purple);
    }
    .ivgva-logout-btn:active {
      transform: translateY(0);
    }
    .ivgva-hamburger {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      gap: 5px;
      width: 40px;
      height: 40px;
      flex-shrink: 0;
      border-radius: var(--ivgva-radius-md);
      border: 1px solid var(--ivgva-border);
      background: var(--ivgva-panel-muted);
      cursor: pointer;
    }
    .ivgva-hamburger span {
      display: block;
      width: 20px;
      height: 2px;
      border-radius: 2px;
      background: var(--ivgva-navy);
      transition: transform 0.2s ease, opacity 0.2s ease;
    }
    .ivgva-hamburger.open span:nth-child(1) { transform: translateY(7px) rotate(45deg); }
    .ivgva-hamburger.open span:nth-child(2) { opacity: 0; }
    .ivgva-hamburger.open span:nth-child(3) { transform: translateY(-7px) rotate(-45deg); }
    @keyframes ivgva-panel-drop {
      from { opacity: 0; transform: translateY(-6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    .ivgva-mobile-panel {
      animation: ivgva-panel-drop 0.2s ease both;
    }
  `}</style>
);

const linkBase = {
  color: 'var(--ivgva-gray)',
  fontFamily: 'var(--font-display)',
  fontSize: 14,
  fontWeight: 600,
  lineHeight: '24px',
  padding: '8px 12px',
  borderRadius: 'var(--ivgva-radius-md)',
  textDecoration: 'none',
  whiteSpace: 'nowrap'
};

function NavLink({ to, children }) {
  const location = useLocation();
  const isActive = location.pathname === to;
  return (
    <Link
      to={to}
      className={`ivgva-navlink${isActive ? ' active' : ''}`}
      style={{
        ...linkBase,
        color: isActive ? 'var(--ivgva-navy)' : 'var(--ivgva-gray)',
        fontWeight: isActive ? 700 : 600,
        background: isActive ? `${ACCENT}26` : 'transparent',
        boxShadow: isActive ? `0 0 0 1px ${ACCENT}40` : 'none'
      }}
    >
      {children}
    </Link>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  // navRef: the whole nav bar, whose width only changes on real
  // window resize — safe to observe with no feedback loop.
  // logoRef: measures actual rendered logo width.
  // rowRef: an invisible, nowrap clone of the link row used purely to
  // measure its natural (unwrapped) width.
  const navRef = useRef(null);
  const logoRef = useRef(null);
  const rowRef = useRef(null);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  function handleNavigate() {
    setMenuOpen(false);
  }

  const isStaff = user && (user.role === 'admin' || user.role === 'secretary' || user.role === 'treasurer');
  const isAdmin = user && user.role === 'admin';
  const isTreasurer = user && user.role === 'treasurer';

  const fits = useFitsRow(navRef, logoRef, rowRef, [user && user.role]);
  const isMobile = !fits;

  // Close the mobile panel automatically if the window grows back
  // past the point where everything fits again.
  useEffect(() => {
    if (fits) setMenuOpen(false);
  }, [fits]);

  const navLinks = (
    <>
      {isStaff && <>
        <NavLink to="/dashboard">Dashboard</NavLink>
        <NavLink to="/members">Members</NavLink>
        {(isAdmin || user?.role === 'secretary') && <NavLink to="/qr-viewer">QR</NavLink>}
        <NavLink to="/penalties">Penalties</NavLink>
        {(isAdmin || user?.role === 'secretary') && <NavLink to="/calendar">Calendar</NavLink>}
      </>}
      {(isAdmin || isTreasurer) && <>
        <NavLink to="/analytics">Analytics</NavLink>
        <NavLink to="/reports">Reports</NavLink>
      </>}
      {(isAdmin || user?.role === 'secretary' || isTreasurer) && <NavLink to="/archive">Archive</NavLink>}
      {isAdmin && <>
        <NavLink to="/audit-log">Log</NavLink>
      </>}
      {(isAdmin || user?.role === 'secretary' || isTreasurer) && <NavLink to="/settings">Settings</NavLink>}
    </>
  );

  const userBlock = user && (
    <>
      <span style={{ opacity: 0.7, marginLeft: 8, fontFamily: 'var(--font-body)', fontSize: 12, fontWeight: 600, color: 'var(--ivgva-gray)', whiteSpace: 'nowrap' }}>
        {user.email} · {user.role}
      </span>
      <button className="btn-outline ivgva-logout-btn" style={{ padding: '6px 14px', fontSize: 13, fontWeight: 700, marginLeft: 4, whiteSpace: 'nowrap' }} onClick={handleLogout}>
        Logout
      </button>
    </>
  );

  return (
    <nav ref={navRef} className="ivgva-navbar" style={{
      position: 'relative',
      display: 'flex', alignItems: 'center', justifyContent: isMobile ? 'flex-start' : 'space-between',
      gap: 12,
      padding: isMobile ? '12px 16px' : '10px 40px',
      minHeight: 64,
      background: 'var(--ivgva-panel)', color: 'var(--ivgva-navy)',
      borderBottom: '1px solid var(--ivgva-border)', boxShadow: 'var(--ivgva-shadow-card)'
    }}>
      <NavbarStyles />

      <div ref={logoRef} style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        {/* Mobile / overflow: hamburger toggle, now on the other side of the seal icon */}
        {isMobile && (
          <button
            className={`ivgva-hamburger${menuOpen ? ' open' : ''}`}
            onClick={() => setMenuOpen(o => !o)}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
          >
            <span /><span /><span />
          </button>
        )}

        <Link to='/dashboard' onClick={handleNavigate}
          style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
          <img src={logo} alt="IVVHOA logo" style={{ width: 44, height: 44, objectFit: 'contain' }} />
        </Link>

        <Link to='/dashboard' onClick={handleNavigate}
          style={{ display: 'flex', alignItems: 'center', fontFamily: 'var(--font-display)', fontWeight: 800, textDecoration: 'none', fontSize: 18, color: 'var(--ivgva-navy)' }}>
          <span className="ivgva-logo-gradient">IVVHOA</span>
        </Link>
      </div>

      {/* Hidden nowrap clone used purely for width measurement.
          Positioned off-screen so it never affects visible layout. */}
      <div
        ref={rowRef}
        aria-hidden="true"
        style={{
          position: 'absolute', top: -9999, left: -9999,
          display: 'flex', alignItems: 'center', gap: 4, fontSize: 13,
          whiteSpace: 'nowrap', visibility: 'hidden', pointerEvents: 'none'
        }}
      >
        {navLinks}
        {userBlock}
      </div>

      {/* Desktop: real horizontal link row, shown once it's confirmed to fit */}
      {!isMobile && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, whiteSpace: 'nowrap', flexShrink: 0 }}>
          {navLinks}
          {userBlock}
        </div>
      )}

      {/* Mobile / overflow: dropdown panel */}
      {isMobile && menuOpen && (
        <div
          className="ivgva-mobile-panel"
          onClick={handleNavigate}
          style={{
            position: 'absolute', top: '100%', left: 0, right: 0,
            display: 'flex', flexDirection: 'column', gap: 4,
            padding: '12px 16px 16px',
            background: 'var(--ivgva-panel)',
            borderBottom: '1px solid var(--ivgva-border)',
            boxShadow: 'var(--ivgva-shadow-dropdown)',
            zIndex: 50
          }}
        >
          {navLinks}
          {user && (
            <>
              <span style={{ opacity: 0.7, margin: '8px 4px 0', fontFamily: 'var(--font-body)', fontSize: 12, fontWeight: 600, color: 'var(--ivgva-gray)' }}>
                {user.email} · {user.role}
              </span>
              <button
                className="btn-outline ivgva-logout-btn"
                style={{ padding: '10px 14px', fontSize: 13, fontWeight: 700, marginTop: 8, width: '100%' }}
                onClick={(e) => { e.stopPropagation(); handleLogout(); }}
              >
                Logout
              </button>
            </>
          )}
        </div>
      )}
    </nav>
  );
}