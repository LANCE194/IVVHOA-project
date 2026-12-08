import { db } from '../db.js';
import { randomUUID as uuid } from 'crypto';

export const Guest = {
  findBySession(sessionId) {
    return db.prepare('SELECT * FROM guests WHERE session_id = ? ORDER BY check_in_at ASC').all(sessionId);
  },
  create({ fullName, hostMemberId = null, sessionId, recordedBy = null }) {
    const id = uuid();
    db.prepare(`
      INSERT INTO guests (id, full_name, host_member_id, session_id, recorded_by)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, fullName, hostMemberId, sessionId, recordedBy);
    return db.prepare('SELECT * FROM guests WHERE id = ?').get(id);
  }
};
