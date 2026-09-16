// Stores scans when the device is offline, syncs later.
// The current frontend always talks to a live backend, so there's no
// client-side offline queue yet. This middleware defines the server-side
// contract for it: a batch-sync endpoint that accepts queued scans with
// client-recorded timestamps and replays them in order.
//
// Usage (once a client implements local queuing):
//   POST /api/attendance/sync  { scans: [{ sessionId, qrValue, type, clientTimestamp }, ...] }
export function offlineQueueBatch(processOne) {
  return async (req, res) => {
    const { scans } = req.body;
    if (!Array.isArray(scans)) {
      return res.status(400).json({ error: 'scans must be an array.' });
    }

    const results = [];
    for (const scan of scans) {
      try {
        const result = await processOne(scan, req.user);
        results.push({ ok: true, scan, result });
      } catch (err) {
        results.push({ ok: false, scan, error: err.message });
      }
    }
    res.json({ results });
  };
}
