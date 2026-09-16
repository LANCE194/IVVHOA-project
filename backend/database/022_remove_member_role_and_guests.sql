-- IVGVA AttendTrack — Remove 'member' user role and guests table
-- Deletes users with role='member' and drops the guests table.

DELETE FROM users WHERE role = 'member';

DROP TABLE IF EXISTS guests;
