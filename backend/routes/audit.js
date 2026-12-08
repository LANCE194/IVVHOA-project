import { Router } from 'express';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin']));

router.get('/', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 200, 1000);
  res.json({ logs: AuditLog.findAll(limit) });
});

export default router;
