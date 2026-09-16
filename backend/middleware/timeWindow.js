import { Session } from '../database/models/Session.js';

// Rejects QR scans if the session is not currently open.
// (Window-based late/absent logic lives in penaltyEngine later; this just
// blocks scans for sessions that are pending or already closed.)
export function timeWindow(req, res, next) {
  const sessionId = req.body.sessionId || req.params.sessionId;
  if (!sessionId) {
    return res.status(400).json({ error: 'sessionId is required.' });
  }

  const session = Session.findById(sessionId);
  if (!session) {
    return res.status(404).json({ error: 'Session not found.' });
  }
  if (session.status !== 'open') {
    return res.status(400).json({ error: `Session is ${session.status}, not open for scanning.` });
  }

  req.session_record = session;
  next();
}
