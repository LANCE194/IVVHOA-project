import { db } from '../db.js';
import { v4 as uuid } from 'uuid';

export const AuditLog = {
  record({ userId = null, action, targetType = null, targetId = null, details = null }) {
    try {
      const id = uuid();
      db.prepare(`
        INSERT INTO audit_log (id, user_id, action, target_type, target_id, details)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, userId, action, targetType, targetId, details ? JSON.stringify(details) : null);
    } catch (err) {
      console.error('Failed to write audit log:', err.message);
    }
  },
  findAll(limit = 200) {
    return db.prepare('SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ?').all(limit);
  }
};
