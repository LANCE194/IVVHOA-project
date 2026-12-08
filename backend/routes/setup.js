import { Router } from 'express';
import { User } from '../database/models/User.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { tursoSync } from '../database/sync/tursoSync.js';
import {
  issueToken, publicUser, validatePassword, normalizeEmail, isValidEmail, hashPassword
} from '../services/authService.js';
import { rateLimit } from '../middleware/security.js';
import { setupAllowedHere } from '../services/portal.js';

// First-run setup: replaces the old hard-coded default accounts. The very
// first person to open a brand-new installation creates the real admin.
const router = Router();

function waitingForCloud() {
  // A device linked to Turso must download existing accounts before anyone
  // is allowed to create a "first" admin.
  return tursoSync.isConfigured() && !tursoSync.isBootstrapped();
}

router.get('/status', (req, res) => {
  const waiting = waitingForCloud();
  const empty = User.count() === 0;
  res.json({
    needsSetup: setupAllowedHere() && !waiting && empty,
    waitingForSync: waiting,
    // Member website with no data yet: cloud sync isn't connected (or the
    // officers haven't set up the desktop app).
    portalNotReady: !setupAllowedHere() && empty
  });
});

router.post('/', rateLimit({ windowMs: 60_000, max: 10 }), (req, res) => {
  if (!setupAllowedHere()) {
    return res.status(403).json({ error: 'Setup is done in the officers’ desktop app.' });
  }
  if (waitingForCloud()) {
    return res.status(503).json({ error: 'Still downloading data from the cloud. Try again in a moment.' });
  }
  if (User.count() > 0) {
    return res.status(409).json({ error: 'This installation is already set up. Please log in.' });
  }

  const { fullName, email, password } = req.body || {};
  const cleanEmail = normalizeEmail(email);
  if (typeof fullName !== 'string' || fullName.trim().length < 2) {
    return res.status(400).json({ error: 'Please enter your full name.' });
  }
  if (!isValidEmail(cleanEmail)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  const problem = validatePassword(password);
  if (problem) return res.status(400).json({ error: problem });

  const user = User.create({
    email: cleanEmail,
    passwordHash: hashPassword(password),
    role: 'admin',
    fullName: fullName.trim()
  });
  User.recordLogin(user.id);
  AuditLog.record({ userId: user.id, action: 'setup_admin_created', targetType: 'user', targetId: user.id });
  res.status(201).json({ token: issueToken(user), user: publicUser(user) });
});

export default router;
