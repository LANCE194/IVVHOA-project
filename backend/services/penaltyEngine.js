import { db } from '../database/db.js';
import { Penalty } from '../database/models/Penalty.js';
import { Settings } from '../database/models/Settings.js';
import { penaltyConfig } from '../config/penalty.config.js';
import crypto from 'crypto';

// Resolves the penalty amount for a given status, checking in order:
// 1. Per-session override (late_penalty_amount / absent_penalty_amount)
// 2. System-wide Settings defaults (penalty_late_amount / penalty_absent_amount)
// 3. Global env-config fallback (penaltyConfig.lateAmount / penaltyConfig.absentAmount)
function resolveAmount(sessionId, status) {
  if (sessionId) {
    const session = db.prepare('SELECT late_penalty_amount, absent_penalty_amount FROM sessions WHERE id = ?').get(sessionId);
    if (session) {
      const perSession = status === 'late' ? session.late_penalty_amount : session.absent_penalty_amount;
      if (perSession != null) return perSession;
    }
  }

  const settingsKey = status === 'late' ? 'penalty_late_amount' : 'penalty_absent_amount';
  const settingsValue = Settings.get(settingsKey);
  if (settingsValue != null) {
    const parsed = Number(settingsValue);
    if (!Number.isNaN(parsed)) return parsed;
  }

  return status === 'late' ? penaltyConfig.lateAmount : penaltyConfig.absentAmount;
}

// Automatically charges a penalty the first time a member's attendance
// record is marked 'late' or 'absent'. Idempotent: won't double-charge
// the same attendance record.
export const penaltyEngine = {
  chargeForAttendance(attendanceRecord) {
    if (!['late', 'absent'].includes(attendanceRecord.status)) return null;

    const already = db.prepare(`
      SELECT id FROM penalties WHERE attendance_id = ?
    `).get(attendanceRecord.id);
    if (already) return null; // already charged

    const amount = resolveAmount(attendanceRecord.session_id, attendanceRecord.status);

    return Penalty.create({
      memberId: attendanceRecord.member_id,
      sessionId: attendanceRecord.session_id,
      attendanceId: attendanceRecord.id,
      reason: attendanceRecord.status,
      amount
    });
  },

  // Run when a session closes: any member who never checked in gets
  // marked absent and charged.
  chargeAbsenteesForSession(sessionId) {
    return db.transaction(() => this._chargeAbsentees(sessionId))();
  },

  _chargeAbsentees(sessionId) {
    const members = db.prepare('SELECT id FROM members WHERE status = ?').all('active');
    const charged = [];

    for (const member of members) {
      const existing = db.prepare(`
        SELECT * FROM attendance WHERE session_id = ? AND member_id = ?
      `).get(sessionId, member.id);

      if (existing) continue; // they checked in (present or late) already

      const id = crypto.randomUUID();
      db.prepare(`
        INSERT INTO attendance (id, session_id, member_id, status)
        VALUES (?, ?, ?, 'absent')
      `).run(id, sessionId, member.id);

      const record = db.prepare('SELECT * FROM attendance WHERE id = ?').get(id);
      const penalty = this.chargeForAttendance(record);
      if (penalty) charged.push(penalty);
    }

    return charged;
  }
};
