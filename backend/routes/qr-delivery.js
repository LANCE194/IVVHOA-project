import { Router } from 'express';
import { qrDeliveryService } from '../services/qrDeliveryService.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin']));

router.post('/member/:memberId', async (req, res) => {
  const { channel } = req.body; // 'sms' | 'email'
  try {
    const result = await qrDeliveryService.deliver(req.params.memberId, channel || 'email');
    AuditLog.record({
      userId: req.user.id,
      action: 'qr_delivery',
      targetType: 'member',
      targetId: req.params.memberId,
      details: { channel: channel || 'email' }
    });
    res.json({ result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
