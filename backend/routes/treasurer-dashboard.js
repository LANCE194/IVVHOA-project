import { Router } from 'express';
import { treasurerDashboardService } from '../services/treasurerDashboardService.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin', 'treasurer']));

router.get('/summary', (req, res) => {
  const summary = treasurerDashboardService.getSummary();
  res.json(summary);
});

router.get('/recent-transactions', (req, res) => {
  const limit = parseInt(req.query.limit) || 10;
  const transactions = treasurerDashboardService.getRecentTransactions(limit);
  res.json(transactions);
});

export default router;
