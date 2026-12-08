import { Router } from 'express';
import { TempStore } from '../database/models/TempStore.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import { runJanitor } from '../services/janitor.js';

// Temporary per-user data (form drafts). Stored only on this device and
// deleted automatically after DRAFT_TTL.
const DRAFT_TTL_SECONDS = 7 * 24 * 60 * 60;
const KEY_RE = /^[a-zA-Z0-9:_-]{1,120}$/;

const router = Router();
router.use(authGuard);

const ns = (req) => `draft:${req.user.id}`;

router.get('/drafts', (req, res) => {
  res.json({ drafts: TempStore.list(ns(req)) });
});

router.get('/drafts/:key', (req, res) => {
  if (!KEY_RE.test(req.params.key)) return res.status(400).json({ error: 'Invalid key.' });
  const entry = TempStore.getEntry(ns(req), req.params.key);
  res.json({ draft: entry });
});

router.put('/drafts/:key', (req, res) => {
  if (!KEY_RE.test(req.params.key)) return res.status(400).json({ error: 'Invalid key.' });
  try {
    const entry = TempStore.set(ns(req), req.params.key, req.body?.value ?? null, DRAFT_TTL_SECONDS);
    res.json({ draft: entry });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/drafts/:key', (req, res) => {
  if (!KEY_RE.test(req.params.key)) return res.status(400).json({ error: 'Invalid key.' });
  res.json({ deleted: TempStore.delete(ns(req), req.params.key) });
});

// Admin: storage overview and manual cleanup.
router.get('/stats', roleCheck(['admin']), (req, res) => {
  res.json({ temp: TempStore.stats() });
});

router.post('/cleanup', roleCheck(['admin']), async (req, res) => {
  res.json({ report: await runJanitor() });
});

export default router;
