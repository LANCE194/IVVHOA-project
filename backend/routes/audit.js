import { Router } from 'express';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
// Read-only audit trail — secretaries can view it, but only admins exist
// as write paths here anyway since the router exposes no mutations.
router.use(roleCheck(['admin', 'secretary']));

router.get('/', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 200, 1000);
  res.json({ logs: AuditLog.findAll(limit) });
});

export default router;
