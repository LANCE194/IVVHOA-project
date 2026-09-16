-- Add expected_amount and method columns to penalties table
ALTER TABLE penalties ADD COLUMN expected_amount REAL;
ALTER TABLE penalties ADD COLUMN method TEXT;
