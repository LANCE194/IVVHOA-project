CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT
);

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('penalty_late_amount', '50'),
  ('penalty_absent_amount', '150'),
  ('penalty_currency', 'PHP'),
  ('session_checkin_window_min', '15'),
  ('session_timeout_minutes', '30'),
  ('email_enabled', 'false'),
  ('email_host', ''),
  ('email_port', ''),
  ('email_user', ''),
  ('email_pass', ''),
  ('sms_enabled', 'false'),
  ('sms_provider', ''),
  ('sms_api_key', ''),
  ('sms_sender_id', ''),
  ('archive_after_days', '90');