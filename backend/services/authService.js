import jwt from 'jsonwebtoken';
import { jwtConfig } from '../config/jwt.config.js';

export function issueToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      memberId: user.member_id || null
    },
    jwtConfig.secret,
    { expiresIn: jwtConfig.expiresIn }
  );
}
