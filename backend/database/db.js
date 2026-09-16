import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dbConfig } from '../config/db.config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const dbDir = path.dirname(dbConfig.path);
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

export const db = new Database(dbConfig.path);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function runMigrations() {
  const files = [
    '001_init_core.sql',
    '002_add_guests.sql',
    '004_add_certs.sql',
    '005_add_payments.sql',
    '006_add_calendar.sql',
    '007_add_archive.sql',
    '008_add_passreset.sql',
    '009_add_settings.sql',
    '010_add_session_location.sql',
    '011_drop_events.sql',
    '012_session_time_windows.sql',
    '013_add_treasurer_role.sql',
    '014_drop_certificates.sql',
    '015_add_proxy_name.sql',
    '016_add_session_penalty_columns.sql',
    '017_add_penalty_archived.sql',
    '018_add_payment_void_columns.sql',
    '019_add_contributions.sql',
    '020_add_contribution_purposes.sql',
    '021_add_expected_amount.sql',
    '022_remove_member_role_and_guests.sql',
    '023_relax_audit_log_fk.sql',
    '024_simplify_penalties.sql',
    '025_add_expected_amount_and_method_to_penalties.sql',
    '026_add_penalty_payment_tracking.sql',
    '027_add_archive_files.sql',
    '028_drop_session_archives.sql'
  ];

  // Create a migrations-tracking table so each migration runs only once.
  db.pragma('foreign_keys = OFF');
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `);

    const already = new Set(
      db.prepare('SELECT filename FROM schema_migrations').all().map(r => r.filename)
    );

    for (const file of files) {
      if (already.has(file)) continue;

      const sql = fs.readFileSync(path.join(__dirname, file), 'utf8');
      try {
        db.exec(sql);
        db.prepare('INSERT INTO schema_migrations (filename) VALUES (?)').run(file);
        console.log(`  ✓ Applied migration: ${file}`);
      } catch (err) {
        if (err.code === 'SQLITE_ERROR' && /duplicate column name/i.test(err.message)) {
          db.prepare('INSERT INTO schema_migrations (filename) VALUES (?)').run(file);
          console.log(`  ⚠ Skipped migration (column already exists): ${file}`);
        } else {
          throw err;
        }
      }
    }
  } finally {
    db.pragma('foreign_keys = ON');
  }
}