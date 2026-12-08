// Temporary, device-local queue for QR scans taken while the server is
// unreachable (e.g. a phone at the venue losing Wi-Fi on the website).
// Scans are replayed through POST /api/backup/sync with their original
// timestamps, so late/on-time is judged by when the scan actually happened.
const KEY = 'ivvhoa_offline_scans';
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000; // stale scans are dropped after 3 days

function read() {
  try {
    const items = JSON.parse(localStorage.getItem(KEY) || '[]');
    const cutoff = Date.now() - MAX_AGE_MS;
    return Array.isArray(items) ? items.filter((s) => Date.parse(s.clientTimestamp) > cutoff) : [];
  } catch {
    return [];
  }
}

function write(items) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // storage full/unavailable — nothing more we can do offline
  }
}

// face: { descriptor, liveness } captured at the venue; the server checks it
// against the enrolled member/proxy faces when the scan is uploaded.
export function queueScan({ sessionId, qrValue, type, face }) {
  const items = read();
  const duplicate = items.some((s) => s.sessionId === sessionId && s.qrValue === qrValue && s.type === type);
  if (!duplicate) {
    items.push({ sessionId, qrValue, type, clientTimestamp: new Date().toISOString(), ...(face ? { face } : {}) });
    write(items);
  }
  return items.length;
}

export function pendingScans(sessionId) {
  const items = read();
  return sessionId ? items.filter((s) => s.sessionId === sessionId) : items;
}

// Sends queued scans; keeps only those that still couldn't reach the server.
// Returns { sent, failed: [{ scan, error }] } — "failed" are scans the server
// rejected (e.g. unknown QR), which are removed from the queue.
export async function flushScans(api) {
  const items = read();
  if (!items.length) return { sent: 0, failed: [] };
  const { results } = await api.syncOfflineScans(items); // throws if still offline → queue kept
  write([]);
  return {
    sent: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).map((r) => ({ scan: r.scan, error: r.error }))
  };
}
