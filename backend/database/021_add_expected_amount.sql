-- IVGVA AttendTrack — Add expected_amount to contributions
-- Tracks what was expected vs what was actually paid.

ALTER TABLE contributions ADD COLUMN expected_amount REAL;
