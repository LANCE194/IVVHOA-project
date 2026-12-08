import { db } from '../database/db.js';

export const treasurerDashboardService = {
  getSummary() {
    // Total collections from contributions
    const totalCollections = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total
      FROM contributions WHERE voided = 0
    `).get().total;

    // Pending amount from unpaid penalties
    const pendingAmount = db.prepare(`
      SELECT COALESCE(SUM(amount - amount_paid), 0) AS total
      FROM penalties WHERE status IN ('unpaid', 'partial') AND archived = 0
    `).get().total;

    // This month's collections
    const now = new Date();
    const monthStr = String(now.getMonth() + 1).padStart(2, '0');
    const start = `${now.getFullYear()}-${monthStr}-01`;
    const end = `${now.getFullYear()}-${monthStr}-31`;

    const thisMonthCollections = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total
      FROM contributions WHERE voided = 0 AND created_at BETWEEN ? AND ?
    `).get(start, end).total;

    // Collection rate (paid penalties vs total penalties)
    const totalPenalties = db.prepare(`
      SELECT COUNT(*) AS count FROM penalties WHERE archived = 0
    `).get().count;

    const paidPenalties = db.prepare(`
      SELECT COUNT(*) AS count FROM penalties WHERE status = 'paid' AND archived = 0
    `).get().count;

    const collectionRate = totalPenalties > 0 
      ? Math.round((paidPenalties / totalPenalties) * 100) 
      : 100;

    return {
      totalCollections,
      pendingAmount,
      thisMonthCollections,
      collectionRate
    };
  },

  getRecentTransactions(limit = 10) {
    // Get recent contributions
    const contributions = db.prepare(`
      SELECT 
        c.id,
        'contribution' AS type,
        m.full_name AS memberName,
        c.amount,
        c.method,
        c.purpose,
        c.created_at AS createdAt
      FROM contributions c
      JOIN members m ON m.id = c.member_id
      WHERE c.voided = 0
      ORDER BY c.created_at DESC
      LIMIT ?
    `).all(limit);

    // Get recent penalty payments
    const penaltyPayments = db.prepare(`
      SELECT 
        pp.id,
        'penalty_payment' AS type,
        m.full_name AS memberName,
        pp.amount,
        pp.method,
        p.reason AS purpose,
        pp.created_at AS createdAt
      FROM penalty_payments pp
      JOIN penalties p ON p.id = pp.penalty_id
      JOIN members m ON m.id = p.member_id
      ORDER BY pp.created_at DESC
      LIMIT ?
    `).all(limit);

    // Combine and sort by date
    const allTransactions = [...contributions, ...penaltyPayments]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, limit);

    return { transactions: allTransactions };
  }
};
