import { Router } from 'express';
import { db } from '../database/db.js';
import { Member } from '../database/models/Member.js';
import { smsService } from '../services/smsService.js';
import { emailService } from '../services/emailService.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin']));

router.get('/status', (req, res) => {
  res.json({ email: emailService.isConfigured(), sms: smsService.isConfigured() });
});

router.post('/test-email', async (req, res) => {
  const to = String(req.body?.to || req.user.email);
  try {
    await emailService.verify();
    const result = await emailService.sendTest(to);
    res.json({ result });
  } catch (err) {
    res.status(400).json({ error: `Email failed: ${err.message}` });
  }
});

router.post('/test-sms', async (req, res) => {
  try {
    const result = await smsService.send(req.body?.to, 'IVVHOA AttendTrack: SMS delivery is working.');
    if (!result.sent) return res.status(400).json({ error: result.reason });
    res.json({ result });
  } catch (err) {
    res.status(400).json({ error: `SMS failed: ${err.message}` });
  }
});

// Sends an SMS to selected members, or to every active member with a phone
// number when memberIds is "all".
router.post('/sms', async (req, res) => {
  const { memberIds, message } = req.body || {};
  if (typeof message !== 'string' || !message.trim()) return res.status(400).json({ error: 'message is required.' });
  if (message.length > 480) return res.status(400).json({ error: 'Message is too long (max 480 characters).' });
  const ids = memberIds === 'all'
    ? db.prepare("SELECT id FROM members WHERE status = 'active'").all().map((r) => r.id)
    : memberIds;
  if (!Array.isArray(ids)) return res.status(400).json({ error: 'memberIds must be an array or "all".' });

  const results = [];
  for (const id of ids) {
    const member = Member.findById(id);
    if (!member || !member.phone) {
      results.push({ memberId: id, sent: false, reason: 'No phone on file' });
      continue;
    }
    try {
      results.push({ memberId: id, name: member.full_name, ...(await smsService.send(member.phone, message.trim())) });
    } catch (err) {
      results.push({ memberId: id, name: member.full_name, sent: false, reason: err.message });
    }
  }

  const sent = results.filter((r) => r.sent).length;
  AuditLog.record({ userId: req.user.id, action: 'notification_sms_broadcast', details: { requested: ids.length, sent } });
  res.json({ sent, failed: results.length - sent, results });
});

export default router;
