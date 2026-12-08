import { db } from '../db.js';

// Keys that are allowed to be read/written. Anything outside this list sent
// in a PUT request is silently ignored, so the endpoint can't be used to
// write arbitrary rows into the table.
const DEFAULTS = {
  penalty_late_amount: '50',
  penalty_absent_amount: '150',
  penalty_currency: 'PHP',
  session_checkin_window_min: '15',
  session_timeout_minutes: '30',
  email_enabled: 'false',
  email_host: '',
  email_port: '',
  email_user: '',
  email_pass: '',
  email_from: '',
  email_secure: 'false',
  app_public_url: '',
  archive_after_days: '90',
  ui_font_size: '14',
  // Face recognition at check-in: off | optional | required
  face_verification: 'required',
  // normal | strict | very_strict (how close a face must be to the enrolled one)
  face_strictness: 'strict',
  // Ask for a blink so a printed/phone photo can't be used
  face_liveness: 'true'
};

export const Settings = {
  getAll() {
    const rows = db.prepare('SELECT key, value FROM settings').all();
    const map = { ...DEFAULTS };
    for (const row of rows) map[row.key] = row.value;
    return map;
  },

  get(key) {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? row.value : DEFAULTS[key];
  },

  // The saved value only (undefined when never set), so callers can fall back
  // to environment variables instead of the built-in default.
  getStored(key) {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? row.value : undefined;
  },

  setMany(entries, updatedBy) {
    const upsert = db.prepare(`
      INSERT INTO settings (key, value, updated_at, updated_by)
      VALUES (?, ?, datetime('now'), ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by
    `);
    for (const [key, value] of Object.entries(entries || {})) {
      if (!(key in DEFAULTS)) continue;
      upsert.run(key, String(value), updatedBy || null);
    }
    return Settings.getAll();
  }
};