-- IVGVA AttendTrack — Contribution Purposes catalog
-- Stores reusable purpose + default amount for Record Contribution dropdown.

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
