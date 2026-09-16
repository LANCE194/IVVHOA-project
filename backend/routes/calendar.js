import { Router } from 'express';
import { db } from '../database/db.js';
import { authGuard } from '../middleware/authGuard.js';

const router = Router();
router.use(authGuard);

function nowPH() {
  const phMs = Date.now() + 8 * 60 * 60 * 1000;
  const d = new Date(phMs);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

router.get('/', (req, res) => {
  res.json({ sessions: db.prepare('SELECT * FROM sessions ORDER BY scheduled_start ASC').all() });
});

router.get('/upcoming', (req, res) => {
  const now = nowPH();
  res.json({ sessions: db.prepare("SELECT * FROM sessions WHERE scheduled_start >= ? ORDER BY scheduled_start ASC").all(now) });
});

export default router;