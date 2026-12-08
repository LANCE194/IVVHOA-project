import { Router } from 'express';
import { Archive } from '../database/models/Archive.js';
import { archiveService } from '../services/archiveService.js';
import { Session } from '../database/models/Session.js';
import { db } from '../database/db.js';
import { backupService } from '../services/backupService.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin']));

router.get('/', (req, res) => {
  res.json({ archives: Archive.findAllActive() });
});

// IMPORTANT: this specific route must be registered BEFORE the generic
// '/:sessionId' route below. Express matches routes in registration
// order, and ':sessionId' matches ANY single path segment — including
// the literal string "run-auto" — so if this were registered after,
// every request here would incorrectly hit the /:sessionId handler
// instead, trying (and failing) to archive a session literally named
// "run-auto".
router.post('/run-auto', (req, res) => {
  const archived = archiveService.runAutoArchive();
  res.json({ archivedCount: archived.length });
});

router.post('/:sessionId', (req, res) => {
  try {
    const archive = archiveService.archiveSession(req.params.sessionId, req.user.id, 'manual');
    AuditLog.record({ userId: req.user.id, action: 'session_archive', targetType: 'session', targetId: req.params.sessionId });
    res.status(201).json({ archive });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:sessionId/restore', (req, res) => {
  const archive = archiveService.restoreSession(req.params.sessionId, req.user.id);
  AuditLog.record({ userId: req.user.id, action: 'session_restore', targetType: 'session', targetId: req.params.sessionId });
  res.json({ archive });
});

// Permanently deletes an archived event and its attendance, penalties and
// payments (Archive page → Delete). Only archived events can be removed here.
router.delete('/:archiveId', async (req, res) => {
  const archive = db.prepare('SELECT * FROM archives WHERE id = ? AND restored_at IS NULL').get(req.params.archiveId);
  if (!archive) return res.status(404).json({ error: 'Archived event not found.' });
  // Safety net: a local backup is taken before anything is destroyed.
  try { await backupService.snapshot('pre-archive-delete'); } catch (err) { console.warn('[archive] backup before delete failed:', err.message); }
  const session = Session.deleteById(archive.session_id);
  if (!session) db.prepare('DELETE FROM archives WHERE id = ?').run(archive.id);
  AuditLog.record({
    userId: req.user.id, action: 'archive_delete', targetType: 'session', targetId: archive.session_id,
    details: { name: session?.name || null }
  });
  res.json({ message: 'Archived event deleted permanently.' });
});

export default router;