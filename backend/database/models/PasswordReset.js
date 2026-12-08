import { db } from '../db.js';
import { randomUUID as uuid } from 'crypto';
import crypto from 'crypto';

export const PasswordReset = {
  findByToken(token) {
    return db.prepare('SELECT * FROM password_resets WHERE token = ?').get(token);
  },
  create(userId, ttlMinutes = 30) {
    const id = uuid();
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();
    db.prepare(`
      INSERT INTO password_resets (id, user_id, token, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(id, userId, token, expiresAt);
    return { id, token, expiresAt };
  },
  markUsed(token) {
    db.prepare(`UPDATE password_resets SET used_at = datetime('now') WHERE token = ?`).run(token);
  },
  isValid(record) {
    if (!record) return false;
    if (record.used_at) return false;
    if (new Date(record.expires_at) < new Date()) return false;
    return true;
  }
};
