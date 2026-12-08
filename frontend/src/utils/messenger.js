// Pure helpers for the messenger UI (unit-tested in messenger.test.js).

export function formatBytes(n) {
  const size = Number(n) || 0;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(size < 10 * 1024 ? 1 : 0)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0] || '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

// A stable colour per person, from a small palette that works on both themes.
const AVATAR_COLORS = ['#2f7d4f', '#177fe1', '#e37f1c', '#9b51e0', '#d0396b', '#0f9d8a', '#7a5c2e', '#4f6bd8'];
export function avatarColor(id) {
  let h = 0;
  for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function dayLabel(iso, now = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (sameDay(d, now)) return 'Today';
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

export function timeLabel(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

// Short timestamp for the conversation list.
export function listTime(iso, now = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (sameDay(d, now)) return timeLabel(iso);
  const diffDays = (now - d) / 86400000;
  if (diffDays < 7) return d.toLocaleDateString(undefined, { weekday: 'short' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// Turns a message list into render rows: day separators, and whether each
// message starts a new "run" from the same sender (to show name/avatar once).
export function buildRows(messages, now = new Date()) {
  const rows = [];
  let lastDay = null;
  let prev = null;
  for (const m of messages) {
    const day = dayLabel(m.createdAt, now);
    if (day !== lastDay) {
      rows.push({ type: 'day', key: `day-${m.createdAt}`, label: day });
      lastDay = day;
      prev = null;
    }
    const gap = prev ? new Date(m.createdAt) - new Date(prev.createdAt) : Infinity;
    const startsRun = !prev || prev.kind === 'system' || m.kind === 'system' || prev.sender?.id !== m.sender?.id || gap > 5 * 60 * 1000;
    rows.push({ type: 'message', key: m.id, message: m, startsRun });
    prev = m;
  }
  return rows;
}

// Merges a freshly loaded "latest page" into what is already on screen,
// keeping older pages the user scrolled back to.
export function mergeMessages(existing, latest) {
  if (!existing.length) return latest;
  if (!latest.length) return [];
  const oldestLatest = latest[0].createdAt;
  const older = existing.filter((m) => m.createdAt < oldestLatest);
  return [...older, ...latest];
}

// Names of people (other than me) who have read up to this message.
export function seenBy(message, participants, myId) {
  if (!message?.mine) return [];
  return participants
    .filter((p) => p.id !== myId && p.lastReadAt && p.lastReadAt >= message.createdAt)
    .map((p) => p.name);
}

export function isImage(file) {
  return /^image\/(png|jpe?g|gif|webp|bmp)$/.test(file?.mime || file?.type || '');
}
export function isVideo(file) {
  return /^video\/(mp4|webm|ogg|quicktime)$/.test(file?.mime || file?.type || '');
}
export function isAudio(file) {
  return /^audio\//.test(file?.mime || file?.type || '');
}

const BLOCKED = /\.(exe|msi|bat|cmd|com|scr|pif|cpl|vbs|vbe|js|jse|mjs|wsf|wsh|ps1|psm1|hta|jar|lnk|reg|dll|sys|msc|gadget|application|appref-ms|sh|apk|app|deb|rpm|dmg|iso|html?|xhtml|svg|php|aspx?)$/i;

// Client-side pre-check (the server checks again).
export function validateFiles(files, { maxFiles = 10, maxMb = 10 } = {}) {
  const list = Array.from(files || []);
  if (list.length > maxFiles) return `You can attach up to ${maxFiles} files at a time.`;
  for (const f of list) {
    if (BLOCKED.test(f.name)) return `"${f.name}" cannot be sent: programs, scripts and web pages are blocked for safety.`;
    if (f.size > maxMb * 1024 * 1024) return `"${f.name}" is larger than ${maxMb} MB.`;
    if (!f.size) return `"${f.name}" is empty.`;
  }
  return null;
}

export const ROLE_LABELS = { admin: 'President', secretary: 'Secretary', treasurer: 'Treasurer', member: 'Member' };
