import { db } from '../db.js';
import { randomUUID as uuid } from 'crypto';

export const Penalty = {
  findById(id) {
    return db.prepare('SELECT * FROM penalties WHERE id = ?').get(id);
  },
  findByMember(memberId) {
    return db.prepare('SELECT * FROM penalties WHERE member_id = ? AND archived = 0 ORDER BY created_at DESC').all(memberId);
  },
  findAll({ sessionId, includeArchived = false } = {}) {
    const conditions = [];
    const params = [];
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
        p.id AS penalty_id
      FROM attendance a
      JOIN members m ON m.id = a.member_id
      JOIN sessions s ON s.id = a.session_id
      LEFT JOIN penalties p ON p.attendance_id = a.id AND p.archived = 0
      WHERE a.session_id = ? AND a.status = 'absent'
      ORDER BY m.full_name
    `).all(defaultAbsentAmount, sessionId);
  },
  create({ memberId, sessionId = null, attendanceId = null, reason, amount, expectedAmount = null, method = null }) {
    const id = uuid();
    db.prepare(`
      INSERT INTO penalties (id, member_id, session_id, attendance_id, reason, amount, expected_amount, method, amount_paid, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'unpaid')
    `).run(id, memberId, sessionId, attendanceId, reason, amount, expectedAmount, method);
    return this.findById(id);
  },
  waive(id, userId, reason) {
    db.prepare(`
      UPDATE penalties SET waived_by = ?, waived_reason = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(userId, reason, id);
    return this.findById(id);
  },
  update(id, { reason, amount, sessionId, expectedAmount, method } = {}) {
    const existing = this.findById(id);
    if (!existing) return null;
    db.prepare(`
      UPDATE penalties SET reason = ?, amount = ?, session_id = ?, expected_amount = ?, method = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      reason !== undefined ? reason : existing.reason,
      amount !== undefined ? amount : existing.amount,
      sessionId !== undefined ? sessionId : existing.session_id,
      expectedAmount !== undefined ? expectedAmount : existing.expected_amount,
      method !== undefined ? method : existing.method,
      id
    );
    return this.findById(id);
  },
  archive(id) {
    db.prepare(`
      UPDATE penalties SET archived = 1, updated_at = datetime('now') WHERE id = ?
    `).run(id);
    return this.findById(id);
  },
  remove(id) {
    db.prepare('DELETE FROM penalties WHERE id = ?').run(id);
  },
  totalForMember(memberId) {
    const row = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total
      FROM penalties WHERE member_id = ? AND archived = 0
    `).get(memberId);
    return row.total;
  },
  totalForMemberAndSession(memberId, sessionId) {
    const row = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count
      FROM penalties WHERE member_id = ? AND session_id = ? AND archived = 0
    `).get(memberId, sessionId);
    return row;
  },
  findUnpaidByMember(memberId) {
    return db.prepare(`
      SELECT p.*, m.full_name, s.name AS session_name
      FROM penalties p
      JOIN members m ON m.id = p.member_id
      LEFT JOIN sessions s ON s.id = p.session_id
      WHERE p.member_id = ? AND p.status IN ('unpaid', 'partial') AND p.archived = 0
      ORDER BY p.created_at DESC
    `).all(memberId);
  },
  recordPayment(penaltyId, { amount, method = null, referenceNo = null, paidBy = null }) {
    const paymentId = uuid();
    const penalty = this.findById(penaltyId);
    if (!penalty) return null;

    const newAmountPaid = (penalty.amount_paid || 0) + amount;
    let newStatus = 'partial';
    if (newAmountPaid >= penalty.amount) {
      newStatus = 'paid';
    }

    db.prepare(`
      INSERT INTO penalty_payments (id, penalty_id, amount, method, reference_no, paid_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(paymentId, penaltyId, amount, method, referenceNo, paidBy);

    db.prepare(`
      UPDATE penalties SET amount_paid = ?, status = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(newAmountPaid, newStatus, penaltyId);

    return this.findById(penaltyId);
  },
  getPayments(penaltyId) {
    return db.prepare(`
      SELECT * FROM penalty_payments WHERE penalty_id = ? ORDER BY created_at ASC
    `).all(penaltyId);
  },
  findPaymentsByIds(penaltyIds) {
    if (!penaltyIds.length) return [];
    const placeholders = penaltyIds.map(() => '?').join(',');
    return db.prepare(`
      SELECT * FROM penalty_payments WHERE penalty_id IN (${placeholders}) ORDER BY created_at ASC
    `).all(...penaltyIds);
  },
  voidPayment(paymentId) {
    const payment = db.prepare('SELECT * FROM penalty_payments WHERE id = ?').get(paymentId);
    if (!payment) return null;

    const penalty = this.findById(payment.penalty_id);
    if (!penalty) return null;

    db.prepare('DELETE FROM penalty_payments WHERE id = ?').run(paymentId);

    const row = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total_paid FROM penalty_payments WHERE penalty_id = ?
    `).get(payment.penalty_id);

    const newAmountPaid = row.total_paid;
    let newStatus = 'unpaid';
    if (newAmountPaid >= penalty.amount) {
      newStatus = 'paid';
    } else if (newAmountPaid > 0) {
      newStatus = 'partial';
    }

    db.prepare(`
      UPDATE penalties SET amount_paid = ?, status = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(newAmountPaid, newStatus, payment.penalty_id);

    return this.findById(payment.penalty_id);
  }
};
