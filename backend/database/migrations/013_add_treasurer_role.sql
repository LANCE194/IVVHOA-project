-- Adds 'treasurer' to the allowed user roles.
-- SQLite cannot alter a CHECK constraint, so the users table is rebuilt.

CREATE TABLE IF NOT EXISTS users_new (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'secretary', 'treasurer', 'member')),
  member_id TEXT,             -- set when role = 'member', links to members.id
  is_active INTEGER NOT NULL DEFAULT 1,
  failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO users_new (
  id, email, password_hash, role, member_id,
  is_active, failed_login_attempts, locked_until, created_at, updated_at
)
SELECT
  id, email, password_hash, role, member_id,
  is_active, failed_login_attempts, locked_until, created_at, updated_at
FROM users;

DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
