-- Simplify penalties table: remove payment tracking columns
-- Penalties become one-time charges with final amount (like contributions)

-- Drop the index that depends on the status column BEFORE dropping it
DROP INDEX IF EXISTS idx_penalties_status;

-- Remove amount_paid column
ALTER TABLE penalties DROP COLUMN amount_paid;

-- Remove status column
ALTER TABLE penalties DROP COLUMN status;

-- Drop the payments table (no longer needed)
DROP TABLE IF EXISTS payments;

