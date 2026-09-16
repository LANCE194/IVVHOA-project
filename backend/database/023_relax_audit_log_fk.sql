-- Relax audit_log foreign key: user_id no longer REFERENCES users(id).
-- Audit logs are an immutable record and must survive user deletion / re-seeding.

CREATE TABLE IF NOT EXISTS audit_log_new (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO audit_log_new (id, user_id, action, target_type, target_id, details, created_at)
SELECT id, user_id, action, target_type, target_id, details, created_at
FROM audit_log;

DROP TABLE audit_log;
ALTER TABLE audit_log_new RENAME TO audit_log;

CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at);
