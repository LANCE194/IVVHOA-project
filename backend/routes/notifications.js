import { Router } from 'express';
import { emailService } from '../services/emailService.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin']));

router.get('/status', (req, res) => {
  // SMS was replaced by the built-in messenger, which needs no setup.
  res.json({ email: emailService.isConfigured(), messenger: true });
});

router.post('/test-email', async (req, res) => {
  const to = String(req.body?.to || req.user.email);
  try {
    await emailService.verify();
    const result = await emailService.sendTest(to);
    res.json({ result });
  } catch (err) {
    res.status(400).json({ error: `Email failed: ${err.message}` });
  }
});

export default router;
