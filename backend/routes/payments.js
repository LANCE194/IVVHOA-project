import { Router } from 'express';
import { Penalty } from '../database/models/Penalty.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import { penaltyConfig } from '../config/penalty.config.js';

const router = Router();
router.use(authGuard);

// Penalties
router.get('/penalties', roleCheck(['admin', 'treasurer', 'secretary']), (req, res) => {
  res.json({ penalties: Penalty.findAll({ sessionId: req.query.sessionId }) });
});

router.get('/penalties/payments', roleCheck(['admin', 'treasurer', 'secretary']), (req, res) => {
  const ids = (req.query.ids || '').split(',').filter(Boolean);
  if (!ids.length) return res.json({ payments: [] });
  res.json({ payments: Penalty.findPaymentsByIds(ids) });
});

router.delete('/penalties/payments/:id', roleCheck(['admin', 'treasurer']), (req, res) => {
  const penalty = Penalty.voidPayment(req.params.id);
  if (!penalty) return res.status(404).json({ error: 'Payment not found.' });
  AuditLog.record({ userId: req.user.id, action: 'penalty_payment_void', targetType: 'penalty_payment', targetId: req.params.id });
  res.json({ penalty });
});

router.get('/penalties/session/:sessionId/absences', roleCheck(['admin', 'treasurer', 'secretary']), (req, res) => {
  res.json({ absences: Penalty.findAbsencesBySession(req.params.sessionId, penaltyConfig.absentAmount) });
});

router.get('/penalties/member/:memberId', roleCheck(['admin', 'secretary', 'treasurer']), (req, res) => {
  res.json({
    penalties: Penalty.findByMember(req.params.memberId),
    total: Penalty.totalForMember(req.params.memberId)
  });
});

router.get('/penalties/member/:memberId/unpaid', roleCheck(['admin', 'secretary', 'treasurer']), (req, res) => {
  const penalties = Penalty.findUnpaidByMember(req.params.memberId);
  res.json({ penalties });
});

router.get('/penalties/summary', roleCheck(['admin', 'treasurer', 'secretary']), (req, res) => {
  const { memberId, sessionId } = req.query;
  if (!memberId || !sessionId) {
    return res.status(400).json({ error: 'memberId and sessionId are required.' });
  }
  const summary = Penalty.totalForMemberAndSession(memberId, sessionId);
  res.json({ summary });
});

router.post('/penalties', roleCheck(['admin', 'treasurer']), (req, res) => {
  const { memberId, sessionId, attendanceId, reason, amount, expectedAmount, method } = req.body;
  if (!memberId || !reason || amount === undefined) {
    return res.status(400).json({ error: 'memberId, reason, and amount are required.' });
  }
  if (!['late', 'absent', 'manual'].includes(reason)) {
    return res.status(400).json({ error: 'reason must be late, absent or manual.' });
  }
  if (!(Number(amount) > 0)) return res.status(400).json({ error: 'amount must be a positive number.' });
  const penalty = Penalty.create({
    memberId, sessionId, attendanceId, reason, amount: Number(amount),
    expectedAmount: expectedAmount == null || expectedAmount === '' ? null : Number(expectedAmount), method
  });
  AuditLog.record({ userId: req.user.id, action: 'penalty_create', targetType: 'penalty', targetId: penalty.id });
  res.status(201).json({ penalty });
});

router.put('/penalties/:id', roleCheck(['admin', 'treasurer']), (req, res) => {
  const existing = Penalty.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Penalty not found.' });

  const { reason, amount, sessionId, expectedAmount, method } = req.body;
  if (reason !== undefined && !['late', 'absent', 'manual'].includes(reason)) {
    return res.status(400).json({ error: 'reason must be late, absent or manual.' });
  }
  if (amount !== undefined && !(Number(amount) > 0)) return res.status(400).json({ error: 'amount must be a positive number.' });
  const penalty = Penalty.update(req.params.id, {
    reason, sessionId, method,
    amount: amount === undefined ? undefined : Number(amount),
    expectedAmount: expectedAmount === undefined ? undefined : (expectedAmount === null || expectedAmount === '' ? null : Number(expectedAmount))
  });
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

router.post('/penalties/:id/pay', roleCheck(['admin', 'treasurer']), (req, res) => {
  const existing = Penalty.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Penalty not found.' });

  const amount = Number(req.body.amount);
  const { method, referenceNo } = req.body;
  if (!(amount > 0)) {
    return res.status(400).json({ error: 'A valid payment amount is required.' });
  }
  const owed = Math.round(((existing.amount || 0) - (existing.amount_paid || 0)) * 100) / 100;
  if (amount > owed + 0.001) {
    return res.status(400).json({ error: owed > 0 ? `Only ₱${owed} is still owed on this penalty.` : 'This penalty is already fully paid.' });
  }

  const penalty = Penalty.recordPayment(req.params.id, {
    amount,
    method: method || null,
    referenceNo: referenceNo || null,
    paidBy: req.user.id,
  });

  AuditLog.record({ userId: req.user.id, action: 'penalty_pay', targetType: 'penalty', targetId: req.params.id });
  res.json({ penalty });
});

export default router;
