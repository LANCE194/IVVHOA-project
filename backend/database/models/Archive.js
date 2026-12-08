import { db } from '../db.js';
import { randomUUID as uuid } from 'crypto';

export const Archive = {
  findBySession(sessionId) {
    return db.prepare('SELECT * FROM archives WHERE session_id = ?').get(sessionId);
  },
  findAllActive() {
    return db.prepare(`
      SELECT a.*, s.name AS session_name, s.scheduled_start FROM archives a
      JOIN sessions s ON s.id = a.session_id
      WHERE a.restored_at IS NULL
      ORDER BY a.archived_at DESC
    `).all();
  },
  create({ sessionId, archivedBy = null, reason = 'manual' }) {
    const id = uuid();
    db.prepare(`
      INSERT INTO archives (id, session_id, archived_by, reason)
      VALUES (?, ?, ?, ?)
    `).run(id, sessionId, archivedBy, reason);
    return this.findBySession(sessionId);
  },
  restore(sessionId, restoredBy) {
    db.prepare(`
      UPDATE archives SET restored_at = datetime('now'), restored_by = ?
      WHERE session_id = ? AND restored_at IS NULL
    `).run(restoredBy, sessionId);
    return this.findBySession(sessionId);
  }
};
