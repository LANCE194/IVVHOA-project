import { db, runMigrations } from '../db.js';

runMigrations();

const lazyMigrations = [
  'ALTER TABLE penalties ADD COLUMN archived INTEGER DEFAULT 0',
  'ALTER TABLE sessions ADD COLUMN late_penalty_amount REAL',
  'ALTER TABLE sessions ADD COLUMN absent_penalty_amount REAL',
  'ALTER TABLE sessions ADD COLUMN time_in_start TEXT',
  'ALTER TABLE sessions ADD COLUMN time_in_end TEXT',
  'ALTER TABLE sessions ADD COLUMN time_out_start TEXT',
  'ALTER TABLE sessions ADD COLUMN time_out_end TEXT'
];

for (const stmt of lazyMigrations) {
  try {
    db.prepare(stmt).run();
  } catch {
  }
}

export { db };
