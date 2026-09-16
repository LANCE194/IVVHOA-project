import jwt from 'jsonwebtoken';
import { jwtConfig } from '../config/jwt.config.js';
import { sessionTimeoutConfig } from '../config/session-timeout.config.js';

// JWTs are stateless, so true server-side inactivity tracking would need a
// session store. As a lightweight approximation, this checks how long ago
// the token was issued against the configured inactivity window, and is
// meant to run after authGuard. For true sliding-expiration behavior,
// pair this with a /auth/refresh endpoint that re-issues short-lived tokens.
export function sessionTimeout(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();

  try {
    const payload = jwt.decode(token);
    if (!payload || !payload.iat) return next();

    const issuedAt = payload.iat * 1000;
    const maxAgeMs = sessionTimeoutConfig.inactivityMinutes * 60 * 1000;
    if (Date.now() - issuedAt > maxAgeMs) {
      return res.status(401).json({ error: 'Session timed out due to inactivity. Please log in again.' });
    }
  } catch {
    // fall through to authGuard, which will reject invalid tokens
  }
  next();
}
