import { addColumnIfMissing, columnNames } from './helpers.js';

// Brings databases up to the officer features added on main: contributions
// and their purposes, payments recorded per penalty (penalty_payments,
// replacing the old payments table), per-event penalty amounts, archived
// penalties and the archive file vault. Guests and session archives are
// gone. Written to be safe on every older layout (fresh, adopted, or a
// database that already has some of these columns).
const tableExists = (db, name) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);

export function up(db) {
  addColumnIfMissing(db, 'sessions', 'late_penalty_amount', 'REAL');
  addColumnIfMissing(db, 'sessions', 'absent_penalty_amount', 'REAL');

  addColumnIfMissing(db, 'penalties', 'archived', 'INTEGER DEFAULT 0');
  addColumnIfMissing(db, 'penalties', 'expected_amount', 'REAL');
  addColumnIfMissing(db, 'penalties', 'method', 'TEXT');
  addColumnIfMissing(db, 'penalties', 'amount_paid', 'REAL DEFAULT 0');
  addColumnIfMissing(db, 'penalties', 'status', "TEXT DEFAULT 'unpaid'");

  db.exec(`
    CREATE TABLE IF NOT EXISTS penalty_payments (
      id TEXT PRIMARY KEY,
      penalty_id TEXT NOT NULL REFERENCES penalties(id),
      amount REAL NOT NULL,
      method TEXT,
      reference_no TEXT,
      paid_by TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_penalty_payments_penalty ON penalty_payments(penalty_id);

    CREATE TABLE IF NOT EXISTS contributions (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id),
      amount REAL NOT NULL CHECK (amount > 0),
      method TEXT NOT NULL CHECK (method IN ('cash', 'gcash', 'bank_transfer', 'check', 'other')),
      reference_no TEXT,
      purpose TEXT,
      notes TEXT,
      recorded_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      voided INTEGER NOT NULL DEFAULT 0,
      void_reason TEXT,
      voided_by TEXT,
      voided_at TEXT,
      expected_amount REAL
    );
    CREATE INDEX IF NOT EXISTS idx_contributions_member ON contributions(member_id);
    CREATE INDEX IF NOT EXISTS idx_contributions_created ON contributions(created_at);

    CREATE TABLE IF NOT EXISTS contribution_purposes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      amount REAL NOT NULL CHECK (amount > 0),
      description TEXT,
      created_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      archived INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_purposes_name ON contribution_purposes(name);

    CREATE TABLE IF NOT EXISTS archive_files (
      id TEXT PRIMARY KEY,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT,
      size INTEGER NOT NULL,
      uploaded_by TEXT REFERENCES users(id),
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
      label TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_archive_files_uploaded ON archive_files(uploaded_at);
  `);
  addColumnIfMissing(db, 'contributions', 'expected_amount', 'REAL');

  // Old payments become penalty payments (voided ones are dropped, as their
  // amounts were already taken back out of penalties.amount_paid).
  if (tableExists(db, 'payments')) {
    const cols = columnNames(db, 'payments');
    const notVoided = cols.has('voided') ? 'WHERE COALESCE(voided, 0) = 0' : '';
    db.exec(`
      INSERT OR IGNORE INTO penalty_payments (id, penalty_id, amount, method, reference_no, paid_by, created_at)
      SELECT id, penalty_id, amount, method, reference_no, recorded_by, COALESCE(paid_at, created_at)
      FROM payments ${notVoided};
      DROP TABLE payments;
    `);
  }

  // Audit entries keep their user id as plain text: the history must survive
  // users being removed or arriving later from another installation.
  const auditSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='audit_log'").get()?.sql || '';
  if (/REFERENCES/i.test(auditSql)) {
    db.exec(`
      CREATE TABLE audit_log_new (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        action TEXT NOT NULL,
        target_type TEXT,
        target_id TEXT,
        details TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO audit_log_new (id, user_id, action, target_type, target_id, details, created_at)
        SELECT id, user_id, action, target_type, target_id, details, created_at FROM audit_log;
      DROP TABLE audit_log;
      ALTER TABLE audit_log_new RENAME TO audit_log;
      CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
    `);
  }

  db.exec('DROP TABLE IF EXISTS guests; DROP TABLE IF EXISTS archives;');
}
