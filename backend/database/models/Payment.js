import { db } from '../db.js';
import { randomUUID as uuid } from 'crypto';

export const Payment = {
  findById(id) {
    return db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
  },
  findByMember(memberId) {
    return db.prepare('SELECT * FROM payments WHERE member_id = ? ORDER BY paid_at DESC').all(memberId);
  },
  findAll() {
    return db.prepare(`
      SELECT pay.*, m.full_name FROM payments pay
      JOIN members m ON m.id = pay.member_id
      ORDER BY pay.paid_at DESC
    `).all();
  },
  create({ penaltyId, memberId, amount, method, referenceNo = null, recordedBy, notes = null }) {
    const id = uuid();
    db.prepare(`
      INSERT INTO payments (id, penalty_id, member_id, amount, method, reference_no, recorded_by, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, penaltyId, memberId, amount, method, referenceNo, recordedBy, notes);
    return this.findById(id);
  },
  void(id, voidedBy, reason = null) {
    db.prepare(`
      UPDATE payments SET voided = 1, void_reason = ?, voided_by = ?, voided_at = datetime('now')
      WHERE id = ?
    `).run(reason, voidedBy, id);
    return this.findById(id);
  }
};