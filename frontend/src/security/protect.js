// Anti-inspection layer for production builds (website + desktop app).
//
// What it does
//   • Blocks the right-click menu and the shortcuts that open developer tools
//     or the page source (F12, Ctrl/Cmd+Shift+I/J/C/K, Ctrl/Cmd+U, Ctrl/Cmd+S).
//   • Detects open developer tools (a `debugger` statement only pauses while
//     they are open) and covers the app until they are closed.
//   • Silences console output and prints a "self-XSS" warning so nobody can be
//     talked into pasting code that steals their session.
//
// Honest limits: a browser always belongs to its user, so this is a deterrent,
// not a lock. The real protection is on the server: every request is checked
// for a valid session and role, data is filtered per user, and the page's
// Content-Security-Policy blocks injected scripts.

const BLOCKED_KEYS = new Set(['I', 'J', 'C', 'K']);

function isBlockedShortcut(e) {
  const key = (e.key || '').toUpperCase();
  const mod = e.ctrlKey || e.metaKey;
  if (e.key === 'F12') return true;
  if (mod && e.shiftKey && BLOCKED_KEYS.has(key)) return true; // DevTools / console / inspector
  if (mod && e.altKey && BLOCKED_KEYS.has(key)) return true; // macOS Cmd+Opt+I/J/C
  if (mod && !e.shiftKey && (key === 'U' || key === 'S')) return true; // view source / save page
  return false;
}

function overlay() {
  let el = document.getElementById('ivvhoa-guard');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'ivvhoa-guard';
  el.setAttribute('role', 'alertdialog');
  el.style.cssText = [
    'position:fixed', 'inset:0', 'z-index:2147483647', 'display:flex', 'align-items:center', 'justify-content:center',
    'background:#14100A', 'color:#E4E3E0', 'font:16px/1.5 system-ui,Segoe UI,sans-serif', 'text-align:center', 'padding:24px'
  ].join(';');
  el.innerHTML = '';
  const box = document.createElement('div');
  box.style.maxWidth = '440px';
  const h = document.createElement('h2');
  h.textContent = 'Developer tools are not allowed';
  h.style.margin = '0 0 8px';
  const p = document.createElement('p');
  p.textContent = 'For the security of members\u2019 information, IVVHOA AttendTrack is hidden while browser developer tools are open. Close them to continue.';
  box.append(h, p);
  el.append(box);
  return el;
}

function setBlocked(blocked) {
  const el = document.getElementById('ivvhoa-guard');
  if (blocked && !el) document.body.appendChild(overlay());
  if (!blocked && el) el.remove();
}

function silenceConsole() {
  const warn = console.warn.bind(console);
  const style = 'color:#d0396b;font-size:28px;font-weight:800';
  warn('%cStop!', style);
  warn('%cThis is a browser feature for developers. If someone told you to copy and paste something here, it is a scam that can give them access to your IVVHOA account.', 'font-size:15px');
  for (const m of ['log', 'info', 'debug', 'table', 'dir', 'dirxml', 'trace', 'group', 'groupCollapsed', 'time', 'timeEnd', 'count']) {
    try { console[m] = () => {}; } catch { /* read-only in some browsers */ }
  }
}

// `debugger` costs nothing when DevTools are closed; when they are open the
// script pauses there, so the elapsed time jumps.
function devtoolsOpen() {
  const start = performance.now();
  // eslint-disable-next-line no-debugger
  debugger;
  return performance.now() - start > 120;
}

export function installProtection({ enabled = true } = {}) {
  if (!enabled || typeof window === 'undefined' || window.__ivvhoaProtected) return;
  window.__ivvhoaProtected = true;

  silenceConsole();

  window.addEventListener('contextmenu', (e) => {
    // Text fields keep their menu (paste, spell-check) for convenience.
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    e.preventDefault();
  }, { capture: true });

  window.addEventListener('keydown', (e) => {
    if (isBlockedShortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, { capture: true });

  // Dragging page images/links out (to inspect them elsewhere) is disabled.
  window.addEventListener('dragstart', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'IMG' || t.tagName === 'A')) e.preventDefault();
  }, { capture: true });

  let strikes = 0;
  const check = () => {
    if (devtoolsOpen()) {
      strikes += 1;
      if (strikes >= 1) setBlocked(true);
    } else {
      strikes = 0;
      setBlocked(false);
    }
  };
  setInterval(check, 1000);
  check();
}

export const __test = { isBlockedShortcut };
