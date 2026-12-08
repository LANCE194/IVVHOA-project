import { Router } from 'express';
import { db } from '../database/db.js';
import { qrDeliveryService } from '../services/qrDeliveryService.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import { tursoSync } from '../database/sync/tursoSync.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin']));

router.post('/member/:memberId', async (req, res) => {
  const channel = req.body?.channel || 'email';
  try {
    const result = await qrDeliveryService.deliver(req.params.memberId, channel, req.user);
    if (!result.sent) return res.status(400).json({ error: result.reason, result });
    AuditLog.record({ userId: req.user.id, action: 'qr_delivery', targetType: 'member', targetId: req.params.memberId, details: { channel } });
    res.json({ result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Sends every active member with a member login their QR pass as a chat
// message (channel "messenger"), or emails everyone with an address.
router.post('/all-messenger', async (req, res) => {
  const members = db.prepare(`
    SELECT m.id FROM members m
    JOIN qr_codes q ON q.member_id = m.id AND q.is_active = 1
    JOIN users u ON u.member_id = m.id AND u.is_active = 1
    WHERE m.status = 'active'
  `).all();
  let sent = 0;
  const failures = [];
  for (const { id } of members) {
    try {
      const r = await qrDeliveryService.deliver(id, 'messenger', req.user);
      if (r.sent) sent += 1; else failures.push({ memberId: id, reason: r.reason });
    } catch (err) {
      failures.push({ memberId: id, reason: err.message });
    }
  }
  AuditLog.record({ userId: req.user.id, action: 'qr_delivery_bulk_messenger', details: { eligible: members.length, sent } });
  tursoSync.schedulePush(250);
  res.json({ eligible: members.length, sent, failures });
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
