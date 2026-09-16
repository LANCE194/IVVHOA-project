import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../database/models/User.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { issueToken } from '../services/authService.js';
import { authGuard } from '../middleware/authGuard.js';
import { loginLimiter, registerFailedAttempt } from '../middleware/loginLimiter.js';

const router = Router();

router.post('/login', loginLimiter, (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const user = User.findByEmail(email.toLowerCase().trim());
  if (!user || !user.is_active) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const valid = bcrypt.compareSync(password, user.password_hash);
  if (!valid) {
    const { locked } = registerFailedAttempt(user);
    if (locked) {
      AuditLog.record({ userId: user.id, action: 'account_locked', targetType: 'user', targetId: user.id });
      return res.status(423).json({ error: 'Too many failed attempts. Account locked for 15 minutes.' });
    }
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  User.resetFailedAttempts(user.id);
  const token = issueToken(user);
  AuditLog.record({ userId: user.id, action: 'login', targetType: 'user', targetId: user.id });

  res.json({
    token,
    user: { id: user.id, email: user.email, role: user.role, memberId: user.member_id }
  });
});

router.get('/me', authGuard, (req, res) => {
  res.json({ user: req.user });
});

router.post('/logout', authGuard, (req, res) => {
  // JWTs are stateless; logout is handled client-side by discarding the token.
  AuditLog.record({ userId: req.user.id, action: 'logout', targetType: 'user', targetId: req.user.id });
  res.json({ message: 'Logged out.' });
});

export default router;
