import { Router } from 'express';
import { Member } from '../database/models/Member.js';
import { smsService } from '../services/smsService.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin']));

// Sends an SMS to one or more members. Push notifications aren't wired up
// yet (no mobile client exists), so this currently covers SMS only.
router.post('/sms', async (req, res) => {
  const { memberIds, message } = req.body;
  if (!Array.isArray(memberIds) || !message) {
    return res.status(400).json({ error: 'memberIds (array) and message are required.' });
  }

  const results = [];
  for (const id of memberIds) {
    const member = Member.findById(id);
    if (!member || !member.phone) {
      results.push({ memberId: id, sent: false, reason: 'No phone on file' });
      continue;
    }
    const result = await smsService.send(member.phone, message);
    results.push({ memberId: id, ...result });
  }

  AuditLog.record({ userId: req.user.id, action: 'notification_sms_broadcast', details: { count: memberIds.length } });
  res.json({ results });
});

export default router;
