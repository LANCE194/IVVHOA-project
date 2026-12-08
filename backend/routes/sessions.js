import { Router } from 'express';
import { Session } from '../database/models/Session.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import { penaltyEngine } from '../services/penaltyEngine.js';

const router = Router();

router.use(authGuard);

router.get('/', roleCheck(['admin', 'secretary', 'treasurer']), (req, res) => {
  res.json({ sessions: Session.findAll() });
});

router.get('/:id', roleCheck(['admin', 'secretary', 'treasurer']), (req, res) => {
  const session = Session.findById(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found.' });
  res.json({ session });
});

router.put('/:id', roleCheck(['admin', 'secretary']), (req, res) => {
  const existing = Session.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Session not found.' });
  const {
    name, description, scheduledStart, timeInStart, timeInEnd, timeOutStart, timeOutEnd,
    latePenaltyAmount, absentPenaltyAmount, location
  } = req.body;
  if (name !== undefined && !name) {
    return res.status(400).json({ error: 'name cannot be empty.' });
  }
  const session = Session.update(req.params.id, {
    name,
    description,
    scheduledStart,
    timeInStart,
    timeInEnd,
    timeOutStart,
    timeOutEnd,
    latePenaltyAmount,
    absentPenaltyAmount,
    location
  });
  AuditLog.record({ userId: req.user.id, action: 'session_update', targetType: 'session', targetId: session.id });
  res.json({ session });
});

router.delete('/:id', roleCheck(['admin', 'secretary']), (req, res) => {
  const existing = Session.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Session not found.' });
  Session.deleteById(req.params.id);
  AuditLog.record({ userId: req.user.id, action: 'session_delete', targetType: 'session', targetId: req.params.id });
  res.json({ message: 'Session deleted.' });
});

router.post('/', roleCheck(['admin', 'secretary']), (req, res) => {
  const {
    name, description, scheduledStart, timeInStart, timeInEnd, timeOutStart, timeOutEnd,
    latePenaltyAmount, absentPenaltyAmount, location
  } = req.body;
  if (!name || !scheduledStart) {
    return res.status(400).json({ error: 'name and scheduledStart are required.' });
  }
  const session = Session.create({
    name,
    description,
    scheduledStart,
    timeInStart,
    timeInEnd,
    timeOutStart,
    timeOutEnd,
    latePenaltyAmount,
    absentPenaltyAmount,
    location,
    createdBy: req.user.id
  });
  AuditLog.record({ userId: req.user.id, action: 'session_create', targetType: 'session', targetId: session.id });
  res.status(201).json({ session });
});

router.post('/:id/open', roleCheck(['admin', 'secretary']), (req, res) => {
  const session = Session.findById(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found.' });
  if (session.status === 'open') return res.status(400).json({ error: 'Session is already open.' });

  const updated = Session.open(req.params.id);
  AuditLog.record({ userId: req.user.id, action: 'session_open', targetType: 'session', targetId: session.id });
  res.json({ session: updated });
});

router.post('/:id/close', roleCheck(['admin', 'secretary']), (req, res) => {
  const session = Session.findById(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found.' });
  if (session.status !== 'open') return res.status(400).json({ error: 'Session is not currently open.' });

  const updated = Session.close(req.params.id);
  const absenteePenalties = penaltyEngine.chargeAbsenteesForSession(req.params.id);
  AuditLog.record({ userId: req.user.id, action: 'session_close', targetType: 'session', targetId: session.id });
  res.json({ session: updated, absenteesCharged: absenteePenalties.length });
});

// Destructive: deletes every session. Requires { confirm: true } in the
// body so this can't be triggered by an accidental click/retry — same
// spirit as the confirm step on member deletion.
router.delete('/', roleCheck(['admin']), (req, res) => {
  if (req.body?.confirm !== true) {
    return res.status(400).json({ error: 'Pass { confirm: true } to delete all sessions.' });
  }
  const result = Session.deleteAll();
  AuditLog.record({ userId: req.user.id, action: 'session_delete_all', targetType: 'session', targetId: 'all' });
  res.json(result);
});

export default router;