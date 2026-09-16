-- IVGVA AttendTrack — Contribution Fund
-- Stores voluntary member contributions (events, projects, general fund).

CREATE TABLE IF NOT EXISTS contributions (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id),
  amount REAL NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('cash', 'gcash', 'bank_transfer', 'check', 'other')),
  reference_no TEXT,
  purpose TEXT,
  notes TEXT,
  recorded_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  voided INTEGER NOT NULL DEFAULT 0,
  void_reason TEXT,
  voided_by TEXT,
  voided_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_contributions_member ON contributions(member_id);
CREATE INDEX IF NOT EXISTS idx_contributions_created ON contributions(created_at);
