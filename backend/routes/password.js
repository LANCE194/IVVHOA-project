import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../database/models/User.js';
import { PasswordReset } from '../database/models/PasswordReset.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { emailService } from '../services/emailService.js';

const router = Router();

router.post('/forgot', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required.' });

  const user = User.findByEmail(email.toLowerCase().trim());

  // Always respond the same way whether or not the account exists,
  // so this endpoint can't be used to enumerate registered emails.
  if (user && user.is_active) {
    const { token } = PasswordReset.create(user.id, 30);
    await emailService.sendPasswordReset(user.email, token);
    AuditLog.record({ userId: user.id, action: 'password_reset_requested', targetType: 'user', targetId: user.id });
  }

  res.json({ message: 'If that email is registered, a reset link has been sent.' });
});

router.post('/reset', (req, res) => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword) {
    return res.status(400).json({ error: 'token and newPassword are required.' });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  const record = PasswordReset.findByToken(token);
  if (!PasswordReset.isValid(record)) {
    return res.status(400).json({ error: 'This reset link is invalid or has expired.' });
  }

  const passwordHash = bcrypt.hashSync(newPassword, 10);
  User.updatePassword(record.user_id, passwordHash);
  User.resetFailedAttempts(record.user_id);
  PasswordReset.markUsed(token);

  AuditLog.record({ userId: record.user_id, action: 'password_reset_completed', targetType: 'user', targetId: record.user_id });

  res.json({ message: 'Password updated. You can now log in with your new password.' });
});

export default router;
