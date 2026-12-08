import { Router } from 'express';
import { Penalty } from '../database/models/Penalty.js';
import { paymentService } from '../services/paymentService.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import { penaltyConfig } from '../config/penalty.config.js';

const router = Router();
router.use(authGuard);

// Penalties
router.get('/penalties', roleCheck(['admin', 'treasurer']), (req, res) => {
  res.json({ penalties: Penalty.findAll({ status: req.query.status, sessionId: req.query.sessionId }) });
});

router.get('/penalties/session/:sessionId/absences', roleCheck(['admin', 'treasurer']), (req, res) => {
  res.json({ absences: Penalty.findAbsencesBySession(req.params.sessionId, penaltyConfig.absentAmount) });
});

router.get('/penalties/member/:memberId', roleCheck(['admin', 'treasurer', 'member']), (req, res) => {
  if (req.user.role === 'member' && req.user.memberId !== req.params.memberId) {
    return res.status(403).json({ error: 'You can only view your own penalties.' });
  }
  res.json({
    penalties: Penalty.findByMember(req.params.memberId),
    balance: Penalty.balanceForMember(req.params.memberId)
  });
});

router.post('/penalties', roleCheck(['admin', 'treasurer']), (req, res) => {
  const { memberId, sessionId, attendanceId, reason, amount } = req.body;
  if (!memberId || !reason || amount === undefined) {
    return res.status(400).json({ error: 'memberId, reason, and amount are required.' });
  }
  if (!['late', 'absent', 'manual'].includes(reason)) {
    return res.status(400).json({ error: 'reason must be late, absent or manual.' });
  }
  if (!(Number(amount) > 0)) return res.status(400).json({ error: 'amount must be a positive number.' });
  const penalty = Penalty.create({ memberId, sessionId, attendanceId, reason, amount: Number(amount) });
  AuditLog.record({ userId: req.user.id, action: 'penalty_create', targetType: 'penalty', targetId: penalty.id });
  res.status(201).json({ penalty });
});

router.put('/penalties/:id', roleCheck(['admin', 'treasurer']), (req, res) => {
  const existing = Penalty.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Penalty not found.' });

  const { reason, amount, sessionId } = req.body;
  const penalty = Penalty.update(req.params.id, { reason, amount, sessionId });
  AuditLog.record({ userId: req.user.id, action: 'penalty_update', targetType: 'penalty', targetId: req.params.id });
  res.json({ penalty });
});

// Removes a penalty from the admin Penalties table only. The row is
// archived (not hard-deleted), so it still appears in the member's own
// payment/penalty history and still counts toward their balance.
router.delete('/penalties/:id', roleCheck(['admin', 'treasurer']), (req, res) => {
  const existing = Penalty.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Penalty not found.' });

  try {
    const penalty = Penalty.archive(req.params.id);
    AuditLog.record({ userId: req.user.id, action: 'penalty_archive', targetType: 'penalty', targetId: req.params.id });
    res.json({ message: 'Penalty removed from list.', penalty });
  } catch (err) {
    console.error(`DELETE /payments/penalties/:id failed for id=${req.params.id}:`, err);
    res.status(500).json({ error: 'Failed to remove penalty.' });
  }
});

router.post('/penalties/:id/waive', roleCheck(['admin', 'treasurer']), (req, res) => {
  const existing = Penalty.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Penalty not found.' });
  if (existing.status === 'paid') return res.status(400).json({ error: 'A fully paid penalty cannot be waived.' });
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
  if (!reason) return res.status(400).json({ error: 'Please give a reason for waiving this penalty.' });
  req.body.reason = reason;
  const penalty = Penalty.waive(req.params.id, req.user.id, req.body.reason || null);
  AuditLog.record({ userId: req.user.id, action: 'penalty_waive', targetType: 'penalty', targetId: req.params.id });
  res.json({ penalty });
});

// Payments
router.post('/', roleCheck(['admin', 'treasurer']), (req, res) => {
  const { penaltyId, amount, method, referenceNo, notes } = req.body;
  const numericAmount = Number(amount);
  if (!penaltyId || !method || !(numericAmount > 0)) {
    return res.status(400).json({ error: 'penaltyId, method, and a positive amount are required.' });
  }
  try {
    const { payment, penalty } = paymentService.recordPayment({
      penaltyId, amount: numericAmount, method, referenceNo, notes, recordedBy: req.user.id
    });
    AuditLog.record({ userId: req.user.id, action: 'payment_record', targetType: 'payment', targetId: payment.id });
    res.status(201).json({ payment, penalty });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
