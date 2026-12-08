import { db } from '../db.js';
import { randomUUID as uuid } from 'crypto';

export const ROLES = ['admin', 'secretary', 'treasurer', 'member'];

// Columns safe to send to the client (never the password hash).
const PUBLIC_COLUMNS = `
  u.id, u.email, u.username, u.role, u.member_id, u.full_name, u.is_active, u.must_change_password,
  u.failed_login_attempts, u.locked_until, u.last_login_at, u.created_at, u.updated_at
`;

export const User = {
  findByEmail(email) {
    return db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
  },
  findByUsername(username) {
    return db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(username);
  },
  // Sign-in name: an email address or a username.
  findByLogin(identifier) {
    const value = String(identifier || '').trim();
    if (!value) return undefined;
    return value.includes('@') ? this.findByEmail(value) : this.findByUsername(value);
  },
  usernamesStartingWith(prefix) {
    return db.prepare('SELECT lower(username) AS u FROM users WHERE substr(lower(username), 1, ?) = ?')
      .all(prefix.length, prefix.toLowerCase()).map((r) => r.u);
  },
  findById(id) {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  },
  findByMemberId(memberId) {
    return db.prepare('SELECT * FROM users WHERE member_id = ?').get(memberId);
  },
  findPublicById(id) {
    return db.prepare(`
      SELECT ${PUBLIC_COLUMNS}, m.full_name AS member_name
      FROM users u LEFT JOIN members m ON m.id = u.member_id
      WHERE u.id = ?
    `).get(id);
  },
  listPublic() {
    return db.prepare(`
      SELECT ${PUBLIC_COLUMNS}, m.full_name AS member_name
      FROM users u LEFT JOIN members m ON m.id = u.member_id
      ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'secretary' THEN 1 WHEN 'treasurer' THEN 2 ELSE 3 END,
               COALESCE(u.full_name, m.full_name, u.email, u.username)
    `).all();
  },
  count() {
    return db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  },
  countActiveAdmins() {
    return db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND is_active = 1").get().c;
  },
  create({ email = null, username = null, passwordHash, role, memberId = null, fullName = null, mustChangePassword = false }) {
    const id = uuid();
    db.prepare(`
      INSERT INTO users (id, email, username, password_hash, role, member_id, full_name, must_change_password)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, email || null, username || null, passwordHash, role, memberId, fullName, mustChangePassword ? 1 : 0);
    return this.findById(id);
  },
  update(id, fields) {
    const map = {
      email: 'email', username: 'username', role: 'role', memberId: 'member_id', fullName: 'full_name', isActive: 'is_active'
    };
    const sets = [];
    const values = [];
    for (const [key, column] of Object.entries(map)) {
      if (fields[key] !== undefined) {
        sets.push(`${column} = ?`);
        values.push(key === 'isActive' ? (fields[key] ? 1 : 0) : fields[key]);
      }
    }
    if (sets.length) {
      db.prepare(`UPDATE users SET ${sets.join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...values, id);
    }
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
  recordLogin(id) {
    db.prepare(`
      UPDATE users SET failed_login_attempts = 0, locked_until = NULL,
        last_login_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(id);
  },
  lockUntil(id, isoTimestamp) {
    db.prepare(`UPDATE users SET locked_until = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(isoTimestamp, id);
  },
  updatePassword(id, passwordHash, { mustChange = false } = {}) {
    db.prepare(`
      UPDATE users SET password_hash = ?, must_change_password = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(passwordHash, mustChange ? 1 : 0, id);
  }
};
