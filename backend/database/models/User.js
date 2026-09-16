import { db } from '../db.js';
import { v4 as uuid } from 'uuid';

export const User = {
  findByEmail(email) {
    return db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  },
  findById(id) {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  },
  create({ email, passwordHash, role, memberId = null }) {
    const id = uuid();
    db.prepare(`
      INSERT INTO users (id, email, password_hash, role, member_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, email, passwordHash, role, memberId);
    return this.findById(id);
  },
  incrementFailedAttempts(id) {
    db.prepare(`
      UPDATE users SET failed_login_attempts = failed_login_attempts + 1, updated_at = datetime('now')
      WHERE id = ?
    `).run(id);
  },
  resetFailedAttempts(id) {
    db.prepare(`
      UPDATE users SET failed_login_attempts = 0, locked_until = NULL, updated_at = datetime('now')
      WHERE id = ?
    `).run(id);
  },
  lockUntil(id, isoTimestamp) {
    db.prepare(`UPDATE users SET locked_until = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(isoTimestamp, id);
  },
  updatePassword(id, passwordHash) {
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(passwordHash, id);
  }
};
