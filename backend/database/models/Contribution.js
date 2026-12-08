import { db } from '../db.js';
import { randomUUID as uuid } from 'crypto';

export const Contribution = {
  findById(id) {
    return db.prepare(`
      SELECT c.*, m.full_name FROM contributions c
      JOIN members m ON m.id = c.member_id
      WHERE c.id = ?
    `).get(id);
  },

  findByMember(memberId) {
    return db.prepare(`
      SELECT c.*, m.full_name FROM contributions c
      JOIN members m ON m.id = c.member_id
      WHERE c.member_id = ? AND c.voided = 0
      ORDER BY c.created_at DESC
    `).all(memberId);
  },

  findByMemberAndPurpose(memberId, purposeName) {
    return db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total_paid, COUNT(*) AS count
      FROM contributions
      WHERE member_id = ? AND purpose = ? AND voided = 0
    `).get(memberId, purposeName);
  },

  findAll() {
    return db.prepare(`
      SELECT c.*, m.full_name FROM contributions c
      JOIN members m ON m.id = c.member_id
      WHERE c.voided = 0
      ORDER BY c.created_at DESC
    `).all();
  },

  create({ memberId, amount, expectedAmount = null, method, referenceNo = null, purpose = null, notes = null, recordedBy }) {
    const id = uuid();
    db.prepare(`
      INSERT INTO contributions (id, member_id, amount, expected_amount, method, reference_no, purpose, notes, recorded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, memberId, amount, expectedAmount, method, referenceNo, purpose, notes, recordedBy);
    return this.findById(id);
  },

  void(id, voidedBy, reason = null) {
    db.prepare(`
      UPDATE contributions SET voided = 1, void_reason = ?, voided_by = ?, voided_at = datetime('now')
      WHERE id = ?
    `).run(reason, voidedBy, id);
    return this.findById(id);
  },

  totalRaised() {
    const row = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count
      FROM contributions WHERE voided = 0
    `).get();
    return { total: row.total, count: row.count };
  }
};
