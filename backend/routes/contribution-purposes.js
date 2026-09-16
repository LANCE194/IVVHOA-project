import { Router } from 'express';
import { ContributionPurpose } from '../database/models/ContributionPurpose.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);

router.get('/', roleCheck(['admin', 'treasurer', 'secretary']), (_req, res) => {
  const purposes = ContributionPurpose.findAll();
  res.json({ purposes });
});

router.post('/', roleCheck(['admin', 'treasurer']), (req, res) => {
  const { name, amount, description } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Purpose name is required.' });
  }
  if (!amount || Number(amount) <= 0) {
    return res.status(400).json({ error: 'Amount must be greater than zero.' });
  }

  const existing = ContributionPurpose.findAll().find(
    (p) => p.name.toLowerCase() === name.trim().toLowerCase()
  );
  if (existing) {
    return res.status(400).json({ error: 'A purpose with that name already exists.' });
  }

  const purpose = ContributionPurpose.create({
    name,
    amount,
    description,
    createdBy: req.user.id
  });
  AuditLog.record({
    userId: req.user.id,
    action: 'contribution_purpose_create',
    targetType: 'contribution_purpose',
    targetId: purpose.id
  });
  res.status(201).json({ purpose });
});

router.put('/:id', roleCheck(['admin', 'treasurer']), (req, res) => {
  const { name, amount, description } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Purpose name is required.' });
  }
  if (!amount || Number(amount) <= 0) {
    return res.status(400).json({ error: 'Amount must be greater than zero.' });
  }

  const existing = ContributionPurpose.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Purpose not found.' });

  const duplicate = ContributionPurpose.findAll().find(
    (p) => p.id !== req.params.id && p.name.toLowerCase() === name.trim().toLowerCase()
  );
  if (duplicate) {
    return res.status(400).json({ error: 'A purpose with that name already exists.' });
  }

  const purpose = ContributionPurpose.update(req.params.id, { name, amount, description });
  AuditLog.record({
    userId: req.user.id,
    action: 'contribution_purpose_update',
    targetType: 'contribution_purpose',
    targetId: req.params.id
  });
  res.json({ purpose });
});

router.delete('/:id', roleCheck(['admin', 'treasurer']), (req, res) => {
  const purpose = ContributionPurpose.findById(req.params.id);
  if (!purpose) return res.status(404).json({ error: 'Purpose not found.' });
  ContributionPurpose.delete(req.params.id);
  AuditLog.record({
    userId: req.user.id,
    action: 'contribution_purpose_delete',
    targetType: 'contribution_purpose',
    targetId: req.params.id
  });
  res.json({ success: true });
});

router.post('/:id/archive', roleCheck(['admin', 'treasurer']), (req, res) => {
  const purpose = ContributionPurpose.findById(req.params.id);
  if (!purpose) return res.status(404).json({ error: 'Purpose not found.' });
  ContributionPurpose.archive(req.params.id);
  AuditLog.record({
    userId: req.user.id,
    action: 'contribution_purpose_archive',
    targetType: 'contribution_purpose',
    targetId: req.params.id
  });
  res.json({ purpose: { ...purpose, archived: 1 } });
});

export default router;
