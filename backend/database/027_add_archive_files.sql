-- Adds the archive file vault table for storing report downloads and imported old files
-- (csv, pdf, excel, word) that admins want to keep.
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
