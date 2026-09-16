import { Router } from 'express';
import { analyticsService } from '../services/analyticsService.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin', 'treasurer', 'secretary']));

router.get('/monthly', (req, res) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  const month = Number(req.query.month) || new Date().getMonth() + 1;
  res.json(analyticsService.monthlySummary(year, month));
});

router.get('/yearly', (req, res) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  res.json(analyticsService.yearlySummary(year));
});

router.get('/contributions/monthly', (req, res) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  const month = Number(req.query.month) || new Date().getMonth() + 1;
  res.json(analyticsService.monthlyContributions(year, month));
});

router.get('/contributions/yearly', (req, res) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  res.json(analyticsService.yearlyContributions(year));
});

router.get('/member/:memberId', (req, res) => {
  res.json(analyticsService.memberAttendanceRate(req.params.memberId));
});

export default router;
