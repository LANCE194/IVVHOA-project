import { Router } from 'express';
import { tursoSync } from '../database/sync/tursoSync.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin']));

router.get('/status', (req, res) => {
  res.json({ sync: tursoSync.getStatus() });
});

router.post('/now', async (req, res) => {
  if (!tursoSync.isConfigured()) return res.status(400).json({ error: 'Cloud sync is not configured.' });
  try {
    const result = await tursoSync.sync();
    res.json({ result, sync: tursoSync.getStatus() });
  } catch (err) {
    res.status(502).json({ error: `Sync failed: ${err.message}`, sync: tursoSync.getStatus() });
  }
});

router.put('/config', async (req, res) => {
  const { url, authToken } = req.body || {};
  // file: URLs (a local libSQL file) only for automated tests.
  const allowed = process.env.ALLOW_FILE_SYNC_URL === 'true' ? /^(libsql|https?|wss?):\/\/|^file:/ : /^(libsql|https?|wss?):\/\//;
  if (typeof url !== 'string' || !allowed.test(url.trim())) {
    return res.status(400).json({ error: 'Enter your Turso database URL (starts with libsql://).' });
  }
  try {
    await tursoSync.configure({ url: url.trim(), authToken: typeof authToken === 'string' ? authToken.trim() : '' });
    AuditLog.record({ userId: req.user.id, action: 'sync_configured', details: { url: tursoSync.getStatus().url } });
    res.json({ sync: tursoSync.getStatus() });
  } catch (err) {
    res.status(400).json({ error: `Could not connect to Turso: ${err.message}` });
  }
});

router.delete('/config', (req, res) => {
  try {
    tursoSync.disable();
    AuditLog.record({ userId: req.user.id, action: 'sync_disabled' });
    res.json({ sync: tursoSync.getStatus() });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
