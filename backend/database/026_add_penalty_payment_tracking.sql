-- Re-add payment tracking to penalties
ALTER TABLE penalties ADD COLUMN amount_paid REAL DEFAULT 0;
ALTER TABLE penalties ADD COLUMN status TEXT DEFAULT 'unpaid';

-- Track individual payment records
CREATE TABLE IF NOT EXISTS penalty_payments (
  id TEXT PRIMARY KEY,
  penalty_id TEXT NOT NULL REFERENCES penalties(id),
  amount REAL NOT NULL,
  method TEXT,
  reference_no TEXT,
  paid_by TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
