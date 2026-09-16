import { db } from '../db.js';
import { v4 as uuid } from 'uuid';

// Philippine Standard Time is a fixed UTC+8 offset (no DST). We compute
// "now" manually instead of relying on SQLite's datetime('now'), because
// that returns UTC and would drift 8 hours from the PH wall-clock time a
// session's scheduled_start represents. Keeping this the same helper/format
// as Session.js so check_in_at / check_out_at line up with scheduled_start.
function nowPH() {
  const phMs = Date.now() + 8 * 60 * 60 * 1000;
  const d = new Date(phMs);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export const Attendance = {
  findBySession(sessionId) {
    return db.prepare(`
      SELECT a.*, m.full_name, m.address
      FROM attendance a
      JOIN members m ON m.id = a.member_id
      WHERE a.session_id = ?
      ORDER BY a.check_in_at ASC
    `).all(sessionId);
  },
  findOne(sessionId, memberId) {
    return db.prepare('SELECT * FROM attendance WHERE session_id = ? AND member_id = ?')
      .get(sessionId, memberId);
  },
  findById(id) {
    return db.prepare(`
      SELECT a.*, m.full_name, m.address
      FROM attendance a
      JOIN members m ON m.id = a.member_id
      WHERE a.id = ?
    `).get(id);
  },
  checkIn({ sessionId, memberId, status = 'present', recordedBy = null }) {
    const existing = this.findOne(sessionId, memberId);
    if (existing) {
      if (existing.check_in_at) return existing; // already checked in
      db.prepare(`
        UPDATE attendance SET check_in_at = ?, status = ?, recorded_by = ?
        WHERE id = ?
      `).run(nowPH(), status, recordedBy, existing.id);
      return this.findOne(sessionId, memberId);
    }
    const id = uuid();
    db.prepare(`
      INSERT INTO attendance (id, session_id, member_id, check_in_at, status, recorded_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, sessionId, memberId, nowPH(), status, recordedBy);
    return this.findOne(sessionId, memberId);
  },
  checkOut({ sessionId, memberId, recordedBy = null }) {
    const existing = this.findOne(sessionId, memberId);
    if (!existing || !existing.check_in_at) return null; // can't check out without checking in
    db.prepare(`
      UPDATE attendance SET check_out_at = ?, recorded_by = COALESCE(?, recorded_by)
      WHERE id = ?
    `).run(nowPH(), recordedBy, existing.id);
    return this.findOne(sessionId, memberId);
  },
  // Manual correction of a single record via the "Edit Record" modal —
  // lets an admin fix status or timestamps directly, independent of the
  // check-in/check-out scan flow.
  update(id, { status, checkInAt, checkOutAt } = {}) {
    const existing = this.findById(id);
    if (!existing) return null;
    db.prepare(`
      UPDATE attendance SET status = ?, check_in_at = ?, check_out_at = ?
      WHERE id = ?
    `).run(
      status !== undefined ? status : existing.status,
      checkInAt !== undefined ? checkInAt : existing.check_in_at,
      checkOutAt !== undefined ? checkOutAt : existing.check_out_at,
      id
    );
    return this.findById(id);
  },
  // Undo a scan entirely — removes the record so the member can scan again.
  delete(id) {
    const result = db.prepare('DELETE FROM attendance WHERE id = ?').run(id);
    return { deleted: result.changes.. };
  }
};
