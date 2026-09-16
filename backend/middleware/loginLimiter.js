import { User } from '../database/models/User.js';

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

// Checks lockout status before credentials are verified, and exposes
// helpers the auth route uses after a failed/successful attempt.
export function loginLimiter(req, res, next) {
  const { email } = req.body;
  if (!email) return next();

  const user = User.findByEmail(email.toLowerCase().trim());
  if (user && user.locked_until && new Date(user.locked_until) > new Date()) {
    return res.status(423).json({ error: 'Account temporarily locked due to too many failed attempts. Try again later.' });
  }
  next();
}

export const loginLimiterConfig = { MAX_ATTEMPTS, LOCK_MINUTES };

export function registerFailedAttempt(user) {
  User.incrementFailedAttempts(user.id);
  const updated = User.findById(user.id);
  if (updated.failed_login_attempts >= MAX_ATTEMPTS) {
    const lockUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000).toISOString();
    User.lockUntil(user.id, lockUntil);
    return { locked: true };
  }
  return { locked: false };
}
