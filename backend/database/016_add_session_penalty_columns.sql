-- Adds per-session default fee columns used by Session.create/update and the
-- penalty engine. Previously only existed via a lazy ALTER in Session.js that
-- silently failed on fresh databases (table not yet created at import time).
ALTER TABLE sessions ADD COLUMN late_penalty_amount REAL;
ALTER TABLE sessions ADD COLUMN absent_penalty_amount REAL;
