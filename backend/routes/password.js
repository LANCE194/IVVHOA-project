import { Router } from 'express';
import { User } from '../database/models/User.js';
import { PasswordReset } from '../database/models/PasswordReset.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { emailService } from '../services/emailService.js';
import { publicBaseUrl } from '../services/messagingConfig.js';
import { validatePassword, normalizeEmail, hashPassword } from '../services/authService.js';
import { rateLimit } from '../middleware/security.js';
import { roleAllowedHere, portal } from '../services/portal.js';

const router = Router();

router.post('/forgot', rateLimit({ windowMs: 15 * 60_000, max: 10 }), async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!email) return res.status(400).json({ error: 'Email is required.' });

  const user = User.findByEmail(email);

  // Always respond the same way whether or not the account exists,
  // so this endpoint can't be used to enumerate registered emails.
  // Only accounts that sign in here: reset tokens are stored on this
  // installation, so the emailed link must come back to it.
  if (user && user.is_active && roleAllowedHere(user.role)) {
    const { token } = PasswordReset.create(user.id, 30);
    try {
      // Website: its public address. Desktop: this app's own address (the link
      // works on this computer while the app is open).
      const base = portal() === 'officers' ? `${req.protocol}://${req.get('host')}` : publicBaseUrl(req);
      await emailService.sendPasswordReset(user.email, token, base);
    } catch (err) {
      console.warn('[email] password reset failed:', err.message);
    }
    AuditLog.record({ userId: user.id, action: 'password_reset_requested', targetType: 'user', targetId: user.id });
  }

  res.json({
    message: emailService.isConfigured()
      ? 'If that email is registered, a reset link has been sent.'
      : 'Email is not set up for this installation. Ask the association admin to reset your password.',
    emailConfigured: emailService.isConfigured()
  });
});

router.post('/reset', rateLimit({ windowMs: 15 * 60_000, max: 20 }), (req, res) => {
  const { token, newPassword } = req.body || {};
  if (!token || !newPassword) {
    return res.status(400).json({ error: 'token and newPassword are required.' });
  }
  const problem = validatePassword(newPassword);
  if (problem) return res.status(400).json({ error: problem });

  const record = PasswordReset.findByToken(token);
  if (!PasswordReset.isValid(record)) {
    return res.status(400).json({ error: 'This reset link is invalid or has expired.' });
  }

  User.updatePassword(record.user_id, hashPassword(newPassword), { mustChange: false });
  User.resetFailedAttempts(record.user_id);
  PasswordReset.markUsed(token);

  AuditLog.record({ userId: record.user_id, action: 'password_reset_completed', targetType: 'user', targetId: record.user_id });

  res.json({ message: 'Password updated. You can now log in with your new password.' });
});

export default router;
