import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { paths } from './paths.config.js';

// Never fall back to a hard-coded secret: anyone who knows it could forge an
// admin token. Use JWT_SECRET when provided (web deployments), otherwise
// generate a random one once per install and keep it in the storage folder.
function resolveSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET !== 'change_this_to_a_long_random_string') {
    return process.env.JWT_SECRET;
  }
  const file = path.join(paths.storageDir, 'jwt-secret');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    // not created yet
  }
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(file, secret, { mode: 0o600 });
  if (process.env.NODE_ENV === 'production') {
    console.warn('[jwt] JWT_SECRET not set; generated one in the storage folder. Set JWT_SECRET for multi-instance web deployments.');
  }
  return secret;
}

export const jwtConfig = {
  secret: resolveSecret(),
  expiresIn: process.env.JWT_EXPIRES_IN || '8h'
};
