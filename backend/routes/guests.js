import { Router } from 'express';
import { Guest } from '../database/models/Guest.js';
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
  const { fullName, hostMemberId, sessionId } = req.body;
  if (!fullName || !sessionId) {
    return res.status(400).json({ error: 'fullName and sessionId are required.' });
  }
  const guest = Guest.create({ fullName, hostMemberId, sessionId, recordedBy: req.user.id });
  AuditLog.record({ userId: req.user.id, action: 'guest_log', targetType: 'guest', targetId: guest.id });
  res.status(201).json({ guest });
});

export default router;
