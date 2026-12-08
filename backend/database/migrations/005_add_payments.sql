-- Adds the payment history table
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  penalty_id TEXT NOT NULL REFERENCES penalties(id),
  member_id TEXT NOT NULL REFERENCES members(id),
  amount REAL NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('cash', 'gcash', 'bank_transfer', 'check', 'other')),
  reference_no TEXT,
  paid_at TEXT NOT NULL DEFAULT (datetime('now')),
  recorded_by TEXT NOT NULL REFERENCES users(id),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payments_member ON payments(member_id);
CREATE INDEX IF NOT EXISTS idx_payments_penalty ON payments(penalty_id);
