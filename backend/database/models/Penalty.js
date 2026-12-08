import { db } from '../db.js';
import { randomUUID as uuid } from 'crypto';

export const Penalty = {
  findById(id) {
    return db.prepare('SELECT * FROM penalties WHERE id = ?').get(id);
  },
  findByMember(memberId) {
    return db.prepare('SELECT * FROM penalties WHERE member_id = ? ORDER BY created_at DESC').all(memberId);
  },
  // Left-joins sessions so the admin table can show which session (if any)
  // a penalty is tied to, alongside its free-text reason.
  // Archived penalties (removed from the Penalties page but kept intact
  // for the member's own record/balance) are excluded unless includeArchived
  // is explicitly requested.
  findAll({ status, sessionId, includeArchived = false } = {}) {
    const conditions = [];
    const params = [];
    if (status) { conditions.push('p.status = ?'); params.push(status); }
    if (sessionId) { conditions.push('p.session_id = ?'); params.push(sessionId); }
    if (!includeArchived) conditions.push('p.archived = 0');
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    return db.prepare(`
      SELECT p.*, m.full_name, s.name AS session_name FROM penalties p
      JOIN members m ON m.id = p.member_id
      LEFT JOIN sessions s ON s.id = p.session_id
      ${where} ORDER BY p.created_at DESC
    `).all(...params);
  },
  findAbsencesBySession(sessionId, defaultAbsentAmount) {
    return db.prepare(`
      SELECT
        a.id AS attendance_id,
        a.member_id,
        m.full_name,
        COALESCE(p.amount, COALESCE(s.absent_penalty_amount, ?)) AS amount,
        COALESCE(p.amount_paid, 0) AS amount_paid,
        COALESCE(p.status, 'unpaid') AS penalty_status,
        p.id AS penalty_id
      FROM attendance a
      JOIN members m ON m.id = a.member_id
      JOIN sessions s ON s.id = a.session_id
      LEFT JOIN penalties p ON p.attendance_id = a.id AND p.archived = 0
      WHERE a.session_id = ? AND a.status = 'absent'
      ORDER BY m.full_name
    `).all(defaultAbsentAmount, sessionId);
  },
  create({ memberId, sessionId = null, attendanceId = null, reason, amount }) {
    const id = uuid();
    db.prepare(`
      INSERT INTO penalties (id, member_id, session_id, attendance_id, reason, amount)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, memberId, sessionId, attendanceId, reason, amount);
    return this.findById(id);
  },
  applyPayment(id, amountPaid) {
    const penalty = this.findById(id);
    if (!penalty) return null;
    const newPaid = penalty.amount_paid + amountPaid;
    const status = newPaid >= penalty.amount ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';
    db.prepare(`
      UPDATE penalties SET amount_paid = ?, status = ?, updated_at = datetime('now') WHERE id = ?
    `).run(newPaid, status, id);
    return this.findById(id);
  },
  waive(id, userId, reason) {
    db.prepare(`
      UPDATE penalties SET status = 'waived', waived_by = ?, waived_reason = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(userId, reason, id);
    return this.findById(id);
  },
  // Lets an admin correct the reason/amount, and (re)link the penalty to a
  // session — e.g. an event penalty was logged before a session existed,
  // or a penalty needs re-labeling with the session's own name.
  update(id, { reason, amount, sessionId } = {}) {
    const existing = this.findById(id);
    if (!existing) return null;
    db.prepare(`
      UPDATE penalties SET reason = ?, amount = ?, session_id = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      reason !== undefined ? reason : existing.reason,
      amount !== undefined ? amount : existing.amount,
      sessionId !== undefined ? sessionId : existing.session_id,
      id
    );
    return this.findById(id);
  },
  // Hides a penalty from the admin Penalties table (findAll) without
  // deleting it — it still shows up in the member's own penalty/payment
  // history (findByMember) and still counts toward their balance.
  archive(id) {
    db.prepare(`
      UPDATE penalties SET archived = 1, updated_at = datetime('now') WHERE id = ?
    `).run(id);
    return this.findById(id);
  },
  // True hard delete — kept for cases where a penalty genuinely needs to be
  // purged (e.g. created by mistake). Not used by the Penalties page's
  // "Remove" button anymore; that calls archive() instead.
  remove(id) {
    db.prepare('DELETE FROM penalties WHERE id = ?').run(id);
  },
  balanceForMember(memberId) {
    const row = db.prepare(`
      SELECT COALESCE(SUM(amount - amount_paid), 0) AS balance
      FROM penalties WHERE member_id = ? AND status NOT IN ('paid', 'waived')
    `).get(memberId);
    return row.balance;
  }
};