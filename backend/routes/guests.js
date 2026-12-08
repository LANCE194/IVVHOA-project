import { Router } from 'express';
import { Guest } from '../database/models/Guest.js';
import { db } from '../database/db.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin', 'secretary']));

router.get('/session/:sessionId', (req, res) => {
  res.json({ guests: Guest.findBySession(req.params.sessionId) });
});

router.post('/', (req, res) => {
  const { fullName, hostMemberId, sessionId } = req.body || {};
  const name = typeof fullName === 'string' ? fullName.trim() : '';
  if (!name || typeof sessionId !== 'string' || !sessionId) {
    return res.status(400).json({ error: 'fullName and sessionId are required.' });
  }
  if (name.length > 120) return res.status(400).json({ error: 'Guest name is too long.' });
  const session = db.prepare('SELECT status FROM sessions WHERE id = ?').get(sessionId);
  if (!session) return res.status(404).json({ error: 'Event not found.' });
  if (session.status !== 'open') return res.status(400).json({ error: 'Guests can only be logged while the event is open.' });
  const guest = Guest.create({ fullName: name, hostMemberId: typeof hostMemberId === 'string' ? hostMemberId : null, sessionId, recordedBy: req.user.id });
  AuditLog.record({ userId: req.user.id, action: 'guest_log', targetType: 'guest', targetId: guest.id });
  res.status(201).json({ guest });
});

export default router;
