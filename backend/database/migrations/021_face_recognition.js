import { addColumnIfMissing } from './helpers.js';

// Face recognition on top of QR check-in: officers enrol the face of each
// member and of the member's proxy (the person allowed to attend for them).
// Only face "descriptors" (128 numbers per sample) and a small photo for the
// officer to compare are stored — never video.
export function up(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS face_profiles (
      id TEXT PRIMARY KEY,                 -- <member_id>:<person>
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      person TEXT NOT NULL CHECK (person IN ('member', 'proxy')),
      person_name TEXT NOT NULL,
      descriptors TEXT NOT NULL,           -- JSON: [[128 numbers], …]
      photo TEXT,                          -- small JPEG data URL
      enrolled_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_face_profiles_member ON face_profiles(member_id);
  `);
  // Who actually attended and how it was confirmed.
  addColumnIfMissing(db, 'attendance', 'attendee_type', "TEXT NOT NULL DEFAULT 'member'"); // member | proxy
  addColumnIfMissing(db, 'attendance', 'attendee_name', 'TEXT');
  addColumnIfMissing(db, 'attendance', 'verified_by', "TEXT NOT NULL DEFAULT 'qr'");     // qr | face | override
  addColumnIfMissing(db, 'attendance', 'face_distance', 'REAL');
}
