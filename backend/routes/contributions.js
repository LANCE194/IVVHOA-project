import { Router } from 'express';
import { Contribution } from '../database/models/Contribution.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import { paymentConfig } from '../config/payment.config.js';

const router = Router();
router.use(authGuard);

router.get('/', roleCheck(['admin', 'treasurer', 'secretary']), (req, res) => {
  const contributions = Contribution.findAll();
  const summary = Contribution.totalRaised();
  res.json({ contributions, summary });
});

router.get('/member/:memberId', roleCheck(['admin', 'treasurer', 'secretary']), (req, res) => {
  const contributions = Contribution.findByMember(req.params.memberId);
  res.json({ contributions });
});

router.get('/member/:memberId/purpose/:purposeName', roleCheck(['admin', 'treasurer', 'secretary']), (req, res) => {
  const result = Contribution.findByMemberAndPurpose(
    req.params.memberId,
    decodeURIComponent(req.params.purposeName)
  );
  res.json({ totalPaid: result.total_paid, count: result.count });
});

router.post('/', roleCheck(['admin', 'treasurer']), (req, res) => {
  const { memberId, amount, expectedAmount, method, referenceNo, purpose, notes } = req.body;
  if (!memberId || !amount || !method) {
    return res.status(400).json({ error: 'memberId, amount, and method are required.' });
  }
  if (!paymentConfig.acceptedMethods.includes(method)) {
    return res.status(400).json({ error: `Unsupported payment method: ${method}` });
  }
  if (Number(amount) <= 0) {
    return res.status(400).json({ error: 'Amount must be greater than zero.' });
  }

  const contribution = Contribution.create({
    memberId,
    amount: Number(amount),
    expectedAmount: expectedAmount ? Number(expectedAmount) : null,
    method,
    referenceNo: referenceNo || null,
    purpose: purpose || null,
    notes: notes || null,
    recordedBy: req.user.id
  });
  AuditLog.record({ userId: req.user.id, action: 'contribution_create', targetType: 'contribution', targetId: contribution.id });
  res.status(201).json({ contribution });
});

router.post('/:id/void', roleCheck(['admin', 'treasurer']), (req, res) => {
  const existing = Contribution.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Contribution not found.' });
  if (existing.voided) return res.status(400).json({ error: 'Contribution is already voided.' });

  const contribution = Contribution.void(req.params.id, req.user.id, req.body.reason || null);
  AuditLog.record({ userId: req.user.id, action: 'contribution_void', targetType: 'contribution', targetId: req.params.id });
  res.json({ contribution });
});

export default router;
