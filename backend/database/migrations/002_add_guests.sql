-- Adds the penalty charge table

CREATE TABLE IF NOT EXISTS penalties (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id),
  session_id TEXT REFERENCES sessions(id),
  attendance_id TEXT REFERENCES attendance(id),
  reason TEXT NOT NULL CHECK (reason IN ('late', 'absent', 'manual')),
  amount REAL NOT NULL,
  amount_paid REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'partial', 'paid', 'waived')),
  waived_by TEXT REFERENCES users(id),
  waived_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_penalties_member ON penalties(member_id);
CREATE INDEX IF NOT EXISTS idx_penalties_status ON penalties(status);
