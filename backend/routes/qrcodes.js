import { Router } from 'express';
import { db } from '../database/db.js';
import { qrService } from '../services/qrService.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();

router.use(authGuard);

// Read-only fetch of a member's active QR — secretaries can view/print
// codes but generation/renewal below stays admin-only.
router.get('/member/:memberId', roleCheck(['admin', 'secretary', 'treasurer']), (req, res) => {
  const qr = db.prepare('SELECT * FROM qr_codes WHERE member_id = ? AND is_active = 1').get(req.params.memberId);
  if (!qr) return res.status(404).json({ error: 'No active QR code for this member.' });
  res.json({ qrCode: qr });
});

router.post('/member/:memberId/generate', roleCheck(['admin']), (req, res) => {
  const qr = qrService.generateForMember(req.params.memberId);
  AuditLog.record({ userId: req.user.id, action: 'qr_generate', targetType: 'member', targetId: req.params.memberId });
  res.status(201).json({ qrCode: qr });
});

router.post('/member/:memberId/renew', roleCheck(['admin']), (req, res) => {
  const qr = qrService.renew(req.params.memberId);
  AuditLog.record({ userId: req.user.id, action: 'qr_renew', targetType: 'member', targetId: req.params.memberId });
  res.status(201).json({ qrCode: qr });
});

export default router;
