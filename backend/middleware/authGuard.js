import jwt from 'jsonwebtoken';
import { jwtConfig } from '../config/jwt.config.js';
import { publicUser } from '../services/authService.js';
import { roleAllowedHere, wrongPortalMessage } from '../services/portal.js';
import { User } from '../database/models/User.js';

// Verifies the Bearer token AND re-checks the account on every request, so a
// deactivated user or a changed role takes effect immediately instead of when
// the token expires.
export function authGuard(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Not authenticated. Missing token.', code: 'NO_TOKEN' });
  }

  let payload;
  try {
    payload = jwt.verify(token, jwtConfig.secret);
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please log in again.', code: 'TOKEN_INVALID' });
  }

  const user = User.findById(payload.id);
  if (!user || !user.is_active) {
    return res.status(401).json({ error: 'This account is no longer active.', code: 'ACCOUNT_INACTIVE' });
  }

  if (!roleAllowedHere(user.role)) {
    return res.status(403).json({ error: wrongPortalMessage(user.role), code: 'WRONG_PORTAL' });
  }

  req.user = publicUser(user);

  // Accounts still on a temporary/default password may only reach the auth
  // endpoints (to change it) until they do.
  if (req.user.mustChangePassword && !req.originalUrl.startsWith('/api/auth/')) {
    return res.status(403).json({ error: 'Please change your password to continue.', code: 'PASSWORD_CHANGE_REQUIRED' });
  }
  next();
}
