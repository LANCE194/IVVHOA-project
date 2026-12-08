import { Router } from 'express';
import { db } from '../database/db.js';
import { nowPH } from '../utils/time.js';
import { authGuard } from '../middleware/authGuard.js';

const router = Router();
router.use(authGuard);


router.get('/', (req, res) => {
  res.json({ sessions: db.prepare('SELECT * FROM sessions ORDER BY scheduled_start ASC').all() });
});

router.get('/upcoming', (req, res) => {
  const now = nowPH();
  res.json({ sessions: db.prepare("SELECT * FROM sessions WHERE scheduled_start >= ? ORDER BY scheduled_start ASC").all(now) });
});

export default router;