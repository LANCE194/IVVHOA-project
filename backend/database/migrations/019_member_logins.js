import { columnNames } from './helpers.js';

// Member portal logins:
// * members usually have no email, so accounts can sign in with a username;
//   email becomes optional (one of the two is required);
// * some databases (made by a build that dropped the member portal) only
//   allow admin/secretary/treasurer — the role check is restored.
// SQLite can't alter constraints, so the table is rebuilt (the migrator runs
// with foreign keys off). Sync triggers are reinstalled at boot.
export function up(db) {
  const have = columnNames(db, 'users');
  db.exec(`
    CREATE TABLE users_new (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE COLLATE NOCASE,
      username TEXT UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'secretary', 'treasurer', 'member')),
      member_id TEXT,
      full_name TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      failed_login_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK (email IS NOT NULL OR username IS NOT NULL)
    )
  `);
  const target = columnNames(db, 'users_new');
  const cols = [...have].filter((c) => target.has(c)).map((c) => `"${c}"`).join(', ');
  db.exec(`INSERT INTO users_new (${cols}) SELECT ${cols} FROM users`);
  db.exec('DROP TABLE users');
  db.exec('ALTER TABLE users_new RENAME TO users');
  db.exec('CREATE INDEX IF NOT EXISTS idx_users_member ON users(member_id)');
}
