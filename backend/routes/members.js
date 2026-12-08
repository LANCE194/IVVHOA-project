import { Router } from 'express';
import { Member } from '../database/models/Member.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { qrService } from '../services/qrService.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import multer from 'multer';
import { planImport, commitImport, IMPORT_TEMPLATE_CSV } from '../services/memberImportService.js';

// Import files are kept in memory only (temporary data) and never stored.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const router = Router();

router.use(authGuard);

router.get('/', roleCheck(['admin', 'secretary', 'treasurer']), (req, res) => {
  res.json({ members: Member.findAll() });
});

// Bulk import (must be registered before '/:id').
router.get('/import/template', roleCheck(['admin']), (req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="members-import-template.csv"');
  res.send(IMPORT_TEMPLATE_CSV);
});

router.post('/import', roleCheck(['admin']), upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a CSV or Excel file to import.' });
  try {
    if (req.query.dryRun === 'true') return res.json({ dryRun: true, ...planImport(req.file.buffer) });
    const result = commitImport(req.file.buffer);
    AuditLog.record({ userId: req.user.id, action: 'member_import', targetType: 'member', targetId: 'bulk', details: { file: req.file.originalname, created: result.created, skipped: result.skip, errors: result.errors } });
    res.json({ dryRun: false, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/:id', roleCheck(['admin', 'secretary', 'treasurer']), (req, res) => {
  const member = Member.findById(req.params.id);
  if (!member) return res.status(404).json({ error: 'Member not found.' });
  res.json({ member });
});

router.post('/', roleCheck(['admin']), (req, res) => {
  const { fullName, address, phone, email, householdId, proxyName } = req.body;
  if (!fullName) return res.status(400).json({ error: 'fullName is required.' });

  const member = Member.create({ fullName, address, phone, email, householdId, proxyName });
  const qrCode = qrService.generateForMember(member.id);
  const latestMember = Member.findById(member.id);
  AuditLog.record({ userId: req.user.id, action: 'member_create', targetType: 'member', targetId: member.id });
  res.status(201).json({ member: latestMember, qrCode });
});

router.put('/:id', roleCheck(['admin']), (req, res) => {
  const existing = Member.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Member not found.' });

  const updated = Member.update(req.params.id, req.body);
  AuditLog.record({ userId: req.user.id, action: 'member_update', targetType: 'member', targetId: req.params.id });
  res.json({ member: updated });
});

router.delete('/:id', roleCheck(['admin']), (req, res) => {
  const existing = Member.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Member not found.' });

  try {
    Member.remove(req.params.id);
  } catch (err) {
    console.error(`DELETE /members/:id failed for id=${req.params.id}:`, err);
    return res.status(500).json({ error: 'Failed to delete member.' });
  }

  AuditLog.record({ userId: req.user.id, action: 'member_delete', targetType: 'member', targetId: req.params.id });
  res.json({ message: 'Member deleted.' });
});

// Destructive: deletes every member. Requires { confirm: true } in the
// body so this can't be triggered by an accidental click/retry.
router.delete('/', roleCheck(['admin']), (req, res) => {
  if (req.body?.confirm !== true) {
    return res.status(400).json({ error: 'Pass { confirm: true } to delete all members.' });
  }

  let result;
  try {
    result = Member.deleteAll();
  } catch (err) {
    console.error('DELETE /members failed:', err);
    return res.status(500).json({ error: 'Failed to delete all members.' });
  }

  AuditLog.record({ userId: req.user.id, action: 'member_delete_all', targetType: 'member', targetId: 'all' });
  res.json(result);
});

export default router;