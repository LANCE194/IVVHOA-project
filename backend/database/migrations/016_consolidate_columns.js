import { addColumnIfMissing } from './helpers.js';

// Columns that used to be added by "lazy" ALTER TABLE calls at model import
// time (Payment.js, Penalty.js, Session.js). Now a single tracked migration.
export function up(db) {
  addColumnIfMissing(db, 'payments', 'voided', 'INTEGER DEFAULT 0');
  addColumnIfMissing(db, 'payments', 'void_reason', 'TEXT');
  addColumnIfMissing(db, 'payments', 'voided_by', 'TEXT');
  addColumnIfMissing(db, 'payments', 'voided_at', 'TEXT');

  addColumnIfMissing(db, 'penalties', 'archived', 'INTEGER DEFAULT 0');

  addColumnIfMissing(db, 'sessions', 'late_penalty_amount', 'REAL');
  addColumnIfMissing(db, 'sessions', 'absent_penalty_amount', 'REAL');
  addColumnIfMissing(db, 'sessions', 'time_in_start', 'TEXT');
  addColumnIfMissing(db, 'sessions', 'time_in_end', 'TEXT');
  addColumnIfMissing(db, 'sessions', 'time_out_start', 'TEXT');
  addColumnIfMissing(db, 'sessions', 'time_out_end', 'TEXT');

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_sessions_start ON sessions(scheduled_start);
    CREATE INDEX IF NOT EXISTS idx_penalties_session ON penalties(session_id);
    CREATE INDEX IF NOT EXISTS idx_penalties_attendance ON penalties(attendance_id);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
    CREATE INDEX IF NOT EXISTS idx_qr_codes_member ON qr_codes(member_id);
  `);
}
