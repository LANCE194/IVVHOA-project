import jwt from 'jsonwebtoken';
import { jwtConfig } from '../config/jwt.config.js';
import { User } from '../database/models/User.js';

export function authGuard(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Not authenticated. Missing token.' });
  }

  try {
    const payload = jwt.verify(token, jwtConfig.secret);

    const user = User.findById(payload.id);
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'User account not found or inactive. Please log in again.' });
    }

    req.user = payload; // { id, email, role, memberId }
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
}
