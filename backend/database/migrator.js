import fs from 'fs';
import path from 'path';
import { paths } from '../config/paths.config.js';
// JS migrations are imported statically so they work identically in tests,
// the dev server and the packaged desktop app.
import * as m016 from './migrations/016_consolidate_columns.js';
import * as m018 from './migrations/018_user_accounts.js';
import * as m019 from './migrations/019_member_logins.js';
import * as m020 from './migrations/020_officer_features.js';
import * as m021 from './migrations/021_face_recognition.js';

const jsMigrations = new Map([
  ['016_consolidate_columns.js', m016],
  ['018_user_accounts.js', m018],
  ['019_member_logins.js', m019],
  ['020_officer_features.js', m020],
  ['021_face_recognition.js', m021]
]);

// Files 001–015 used to be re-executed on every boot (013 even rebuilt the
// users table each time). They are now tracked in schema_migrations and run
// exactly once. Databases created by the old code are "adopted": the legacy
// files are replayed one final time with the old tolerant behaviour, then
// recorded as applied.
const LEGACY = [
  '001_init_core.sql', '002_add_guests.sql', '004_add_certs.sql', '005_add_payments.sql',
  '006_add_calendar.sql', '007_add_archive.sql', '008_add_passreset.sql', '009_add_settings.sql',
  '010_add_session_location.sql', '011_drop_events.sql', '012_session_time_windows.sql',
  '013_add_treasurer_role.sql', '014_drop_certificates.sql', '015_add_proxy_name.sql'
];

function listMigrationFiles() {
  return fs.readdirSync(paths.migrationsDir)
    .filter((f) => /^\d{3}_.+\.(sql|js)$/.test(f))
    .sort();
}

function tableExists(db, name) {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
}

export function migrate(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);

  const applied = new Set(db.prepare('SELECT name FROM schema_migrations').all().map((r) => r.name));
  const record = db.prepare('INSERT OR IGNORE INTO schema_migrations (name) VALUES (?)');

  db.pragma('foreign_keys = OFF');
  try {
    // Adopt a pre-tracking database.
    if (applied.size === 0 && tableExists(db, 'users')) {
      for (const file of LEGACY) {
        const sql = fs.readFileSync(path.join(paths.migrationsDir, file), 'utf8');
        try {
          db.exec(sql);
        } catch (err) {
          if (!/duplicate column name|no such column/.test(err.message)) throw err;
        }
        record.run(file);
        applied.add(file);
      }
    }

    const ran = [];
    for (const file of listMigrationFiles()) {
      if (applied.has(file)) continue;
      const full = path.join(paths.migrationsDir, file);
      if (file.endsWith('.sql')) {
        const sql = fs.readFileSync(full, 'utf8');
        db.transaction(() => {
          db.exec(sql);
          record.run(file);
        })();
      } else {
        const mod = jsMigrations.get(file);
        if (!mod) throw new Error(`JS migration ${file} is not registered in migrator.js`);
        db.transaction(() => {
          mod.up(db);
          record.run(file);
        })();
      }
      ran.push(file);
    }
    const fkProblems = db.pragma('foreign_key_check');
    if (fkProblems.length) {
      console.warn(`[migrate] ${fkProblems.length} pre-existing foreign key inconsistencies (left untouched).`);
    }
    return ran;
  } finally {
    db.pragma('foreign_keys = ON');
  }
}
