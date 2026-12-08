import { Router } from 'express';
import { db } from '../database/db.js';
import { qrDeliveryService } from '../services/qrDeliveryService.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin']));

router.post('/member/:memberId', async (req, res) => {
  const channel = req.body?.channel || 'email';
  try {
    const result = await qrDeliveryService.deliver(req.params.memberId, channel);
    if (!result.sent) return res.status(400).json({ error: result.reason, result });
    AuditLog.record({ userId: req.user.id, action: 'qr_delivery', targetType: 'member', targetId: req.params.memberId, details: { channel } });
    res.json({ result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Emails every active member who has an email address their QR pass.
router.post('/all', async (req, res) => {
  const members = db.prepare(`
    SELECT m.id FROM members m JOIN qr_codes q ON q.member_id = m.id AND q.is_active = 1
    WHERE m.status = 'active' AND m.email IS NOT NULL AND TRIM(m.email) != ''
  `).all();
  let sent = 0;
  const failures = [];
  for (const { id } of members) {
    try {
      const r = await qrDeliveryService.deliver(id, 'email');
      if (r.sent) sent += 1;
      else { failures.push({ memberId: id, reason: r.reason }); if (/not configured/i.test(r.reason)) break; }
    } catch (err) {
      failures.push({ memberId: id, reason: err.message });
    }
  }
  AuditLog.record({ userId: req.user.id, action: 'qr_delivery_bulk', details: { eligible: members.length, sent } });
  res.json({ eligible: members.length, sent, failures });
});

export default router;
