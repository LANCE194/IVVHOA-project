-- Adds certificate generation log
CREATE TABLE IF NOT EXISTS certificates (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id),
  cert_type TEXT NOT NULL DEFAULT 'attendance',
  period_start TEXT,
  period_end TEXT,
  file_path TEXT,
  generated_by TEXT NOT NULL REFERENCES users(id),
  generated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_certificates_member ON certificates(member_id);
