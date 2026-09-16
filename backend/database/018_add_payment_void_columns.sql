-- Adds columns for the payment void workflow. Previously only existed via a
-- lazy ALTER in Payment.js that silently failed on fresh databases.
ALTER TABLE payments ADD COLUMN voided INTEGER DEFAULT 0;
ALTER TABLE payments ADD COLUMN void_reason TEXT;
ALTER TABLE payments ADD COLUMN voided_by TEXT;
ALTER TABLE payments ADD COLUMN voided_at TEXT;
