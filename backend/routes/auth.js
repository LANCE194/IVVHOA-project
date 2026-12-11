import { Router } from 'express';
import { User } from '../database/models/User.js';
import { AuditLog } from '../database/models/AuditLog.js';
import {
  issueToken, publicUser, validatePassword, hashPassword, checkPassword
} from '../services/authService.js';
import { authGuard } from '../middleware/authGuard.js';
import { loginLimiter, registerFailedAttempt } from '../middleware/loginLimiter.js';
import { rateLimit } from '../middleware/security.js';
import { roleAllowedHere, wrongPortalMessage, officersOnline, OFFICER_ROLES } from '../services/portal.js';
import { usesFactoryPassword } from '../services/defaultAccounts.js';
import { isDemo } from '../services/demo.js';

const router = Router();

router.post('/login', rateLimit({ windowMs: 60_000, max: 20 }), loginLimiter, (req, res) => {
  // "login" is an email address or a username ("email" kept for old clients).
  const { password } = req.body || {};
  const login = req.body?.login ?? req.body?.email;
  if (typeof login !== 'string' || typeof password !== 'string' || !login.trim() || !password) {
    return res.status(400).json({ error: 'Username or email and password are required.' });
  }

  const user = User.findByLogin(login);
  if (!user || !user.is_active) {
    return res.status(401).json({ error: 'Invalid username/email or password.' });
  }

  // A password copied from a message often picks up a space before or after
  // it; the exact text is tried first, then without those spaces.
  const trimmed = password.trim();
  const usedPassword = checkPassword(password, user.password_hash) ? password
    : (trimmed !== password && trimmed.length > 0 && checkPassword(trimmed, user.password_hash)) ? trimmed
      : null;
  if (usedPassword === null) {
    // The visitor demo's shared accounts are never locked by wrong guesses.
    const { locked } = isDemo() ? { locked: false } : registerFailedAttempt(user);
    if (locked) {
      AuditLog.record({ userId: user.id, action: 'account_locked', targetType: 'user', targetId: user.id });
      return res.status(423).json({ error: 'Too many failed attempts. Account locked for 15 minutes.' });
    }
    return res.status(401).json({ error: 'Invalid username/email or password.' });
  }

  // Checked after the password, so the message never reveals which
  // accounts exist to someone who doesn't know the password.
  if (!roleAllowedHere(user.role)) {
    return res.status(403).json({ error: wrongPortalMessage(user.role), code: 'WRONG_PORTAL' });
  }

  // Officers on the website / phone app: the factory passwords are public
  // (they are in the code), so they only work on the desktop app.
  if (officersOnline() && OFFICER_ROLES.includes(user.role)
      && usesFactoryPassword(user, usedPassword)) {
    return res.status(403).json({
      error: 'For security, change this officer account’s default password on the desktop app first (Change my password). Then sign in here with the new password.',
      code: 'DEFAULT_PASSWORD_ONLINE'
    });
  }

  User.recordLogin(user.id);
  AuditLog.record({ userId: user.id, action: 'login', targetType: 'user', targetId: user.id });
  res.json({ token: issueToken(user), user: publicUser(user) });
});

router.get('/me', authGuard, (req, res) => {
  res.json({ user: req.user });
});

router.post('/change-password', authGuard, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const user = User.findById(req.user.id);
  if (typeof currentPassword !== 'string' || !checkPassword(currentPassword, user.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  const problem = validatePassword(newPassword);
  if (problem) return res.status(400).json({ error: problem });
  if (currentPassword === newPassword) {
    return res.status(400).json({ error: 'Choose a password different from the current one.' });
  }

  User.updatePassword(user.id, hashPassword(newPassword), { mustChange: false });
  AuditLog.record({ userId: user.id, action: 'password_changed', targetType: 'user', targetId: user.id });
  const updated = User.findById(user.id);
  res.json({ token: issueToken(updated), user: publicUser(updated) });
});

router.post('/logout', authGuard, (req, res) => {
  // JWTs are stateless; the client discards the token.
  AuditLog.record({ userId: req.user.id, action: 'logout', targetType: 'user', targetId: req.user.id });
  res.json({ message: 'Logged out.' });
});

export default router;
