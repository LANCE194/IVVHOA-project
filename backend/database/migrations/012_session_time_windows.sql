ALTER TABLE sessions ADD COLUMN time_in_start TEXT;
ALTER TABLE sessions ADD COLUMN time_in_end TEXT;
ALTER TABLE sessions ADD COLUMN time_out_start TEXT;
ALTER TABLE sessions ADD COLUMN time_out_end TEXT;
ALTER TABLE sessions DROP COLUMN scheduled_end;
ALTER TABLE sessions DROP COLUMN checkin_window_min;