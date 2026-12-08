-- Temporary data: local-only, expires automatically (see services/janitor.js).
-- Never replicated to Turso.
CREATE TABLE IF NOT EXISTS temp_store (
  namespace TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (namespace, key)
);
CREATE INDEX IF NOT EXISTS idx_temp_store_expires ON temp_store(expires_at);

-- Turso replication bookkeeping (local-only).
CREATE TABLE IF NOT EXISTS _sync_meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
INSERT OR IGNORE INTO _sync_meta (key, value) VALUES ('applying', '0');

-- Every change to a permanent table lands here (via triggers) until it has
-- been pushed to Turso.
CREATE TABLE IF NOT EXISTS _sync_outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  tbl TEXT NOT NULL,
  pk TEXT NOT NULL,
  op TEXT NOT NULL CHECK (op IN ('upsert', 'delete')),
  changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_sync_outbox_row ON _sync_outbox(tbl, pk);
