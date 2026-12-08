-- Adds the guest visitor table and the penalty charge table
-- (penalties wasn't in the original doc's migration list but is required
-- by payments.js / penaltyEngine — added here as part of this slice)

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

CREATE TABLE IF NOT EXISTS guests (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  host_member_id TEXT REFERENCES members(id),
  session_id TEXT NOT NULL REFERENCES sessions(id),
  check_in_at TEXT NOT NULL DEFAULT (datetime('now')),
  recorded_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_penalties_member ON penalties(member_id);
CREATE INDEX IF NOT EXISTS idx_penalties_status ON penalties(status);
CREATE INDEX IF NOT EXISTS idx_guests_session ON guests(session_id);
