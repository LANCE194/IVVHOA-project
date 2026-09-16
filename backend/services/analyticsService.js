import { db } from '../database/db.js';

export const analyticsService = {
  // Monthly summary: per-session attendance counts within a date range.
  monthlySummary(year, month) {
    const monthStr = String(month).padStart(2, '0');
    const start = `${year}-${monthStr}-01`;
    const end = `${year}-${monthStr}-31`;

    const sessions = db.prepare(`
      SELECT id, name, scheduled_start FROM sessions
      WHERE scheduled_start BETWEEN ? AND ?
      ORDER BY scheduled_start ASC
    `).all(start, end);

    const summary = sessions.map((s) => {
      const counts = db.prepare(`
        SELECT status, COUNT(*) as count FROM attendance WHERE session_id = ? GROUP BY status
      `).all(s.id);
      const byStatus = { present: 0, late: 0, absent: 0 };
      for (const c of counts) byStatus[c.status] = c.count;
      return { session: s, ...byStatus, total: byStatus.present + byStatus.late + byStatus.absent };
    });

    const totalMembers = db.prepare(`SELECT COUNT(*) as c FROM members WHERE status = 'active'`).get().c;
    const totalPenalties = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total FROM penalties
      WHERE created_at BETWEEN ? AND ?
    `).get(start, end).total;

    return { year, month, totalMembers, totalPenalties, sessions: summary };
  },

  // Yearly summary: aggregated attendance rate per month.
  yearlySummary(year) {
    const months = [];
    for (let m = 1; m <= 12; m++) {
      const monthStr = String(m).padStart(2, '0');
      const start = `${year}-${monthStr}-01`;
      const end = `${year}-${monthStr}-31`;

      const row = db.prepare(`
        SELECT
          SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) as present,
          SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) as late,
          SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) as absent
        FROM attendance a
        JOIN sessions s ON s.id = a.session_id
        WHERE s.scheduled_start BETWEEN ? AND ?
      `).get(start, end);

      const present = row.present || 0;
      const late = row.late || 0;
      const absent = row.absent || 0;
      const total = present + late + absent;
      const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

      months.push({ month: m, present, late, absent, attendanceRate: rate });
    }
    return { year, months };
  },

  monthlyContributions(year, month) {
    const monthStr = String(month).padStart(2, '0');
    const start = `${year}-${monthStr}-01`;
    const end = `${year}-${monthStr}-31`;

    const row = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count,
             COUNT(DISTINCT member_id) AS uniqueMembers
      FROM contributions WHERE voided = 0 AND created_at BETWEEN ? AND ?
    `).get(start, end);

    const avgAmount = row.count > 0 ? Math.round(row.total / row.count) : 0;

    const byPurpose = db.prepare(`
      SELECT COALESCE(purpose, 'Uncategorized') AS purpose, SUM(amount) AS total, COUNT(*) AS count
      FROM contributions WHERE voided = 0 AND created_at BETWEEN ? AND ?
      GROUP BY purpose ORDER BY total DESC
    `).all(start, end);

    const byMethod = db.prepare(`
      SELECT method, SUM(amount) AS total, COUNT(*) AS count
      FROM contributions WHERE voided = 0 AND created_at BETWEEN ? AND ?
      GROUP BY method ORDER BY total DESC
    `).all(start, end);

    return { year, month, total: row.total, count: row.count, uniqueMembers: row.uniqueMembers, avgAmount, byPurpose, byMethod };
  },

  yearlyContributions(year) {
    const months = [];
    for (let m = 1; m <= 12; m++) {
      const monthStr = String(m).padStart(2, '0');
      const start = `${year}-${monthStr}-01`;
      const end = `${year}-${monthStr}-31`;

      const row = db.prepare(`
        SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count,
               COUNT(DISTINCT member_id) AS uniqueMembers
        FROM contributions WHERE voided = 0 AND created_at BETWEEN ? AND ?
      `).get(start, end);

      months.push({ month: m, total: row.total, count: row.count, uniqueMembers: row.uniqueMembers });
    }
    return { year, months };
  },

  memberAttendanceRate(memberId) {
    const row = db.prepare(`
      SELECT
        SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END) as attended,
        COUNT(*) as total
      FROM attendance WHERE member_id = ?
    `).get(memberId);
    const rate = row.total > 0 ? Math.round((row.attended / row.total) * 100) : 0;
    return { attended: row.attended || 0, total: row.total || 0, rate };
  }
};
