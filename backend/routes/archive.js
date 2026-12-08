import { Router } from 'express';
import { Archive } from '../database/models/Archive.js';
import { archiveService } from '../services/archiveService.js';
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

export default router;