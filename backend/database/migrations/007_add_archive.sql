-- Adds the session archive table
CREATE TABLE IF NOT EXISTS archives (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  archived_at TEXT NOT NULL DEFAULT (datetime('now')),
  archived_by TEXT REFERENCES users(id),
  reason TEXT NOT NULL DEFAULT 'auto' CHECK (reason IN ('auto', 'manual')),
  restored_at TEXT,
  restored_by TEXT REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_archives_session ON archives(session_id);
