import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { dbConfig } from '../config/db.config.js';
import { migrate } from './migrator.js';
import { isForeignDatabase, importLegacyDatabase } from './legacyImport.js';
import { installMessengerTriggers } from './messengerTriggers.js';

if (dbConfig.path !== ':memory:') {
  fs.mkdirSync(path.dirname(dbConfig.path), { recursive: true });
}

// A database made by an incompatible earlier build (the previous desktop
// release) can't be migrated in place. It is renamed — never modified — and
// its data is imported into a fresh database by runMigrations().
function setAsideForeignDatabase(file) {
  if (!isForeignDatabase(file)) return null;
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const moved = file.replace(/\.db$/i, '') + `.previous-version-${stamp}.db`;
  fs.renameSync(file, moved);
  for (const ext of ['-wal', '-shm']) {
    if (fs.existsSync(file + ext)) fs.renameSync(file + ext, moved + ext);
  }
  console.log(`[db] Database from a previous version kept as ${moved}; importing its data into a new database.`);
  return moved;
}
const previousVersionFile = setAsideForeignDatabase(dbConfig.path);

// better-sqlite3 is the primary, local, synchronous store: every request is
// served from this file, so the app is fast and keeps working offline.
// Turso replication (database/sync) runs alongside it in the background.
export const db = new Database(dbConfig.path);
db.pragma('journal_mode = WAL');
// FULL: a saved change is on disk before the request answers, so even a power
// cut or Windows crash right after saving cannot lose it (WAL keeps it fast).
db.pragma('synchronous = FULL');
db.pragma('busy_timeout = 5000');
db.pragma('foreign_keys = ON');

export function runMigrations() {
  const ran = migrate(db);
  installMessengerTriggers(db);
  if (previousVersionFile) {
    try {
      const report = importLegacyDatabase(db, previousVersionFile);
      const parts = Object.entries(report.tables).filter(([, t]) => t.imported).map(([n, t]) => `${n} ${t.imported}`);
      console.log(`[db] Imported from previous version: ${parts.join(', ') || 'nothing'} (${report.skipped} rows skipped or already present).`);
    } catch (err) {
      console.error(`[db] Import from ${previousVersionFile} failed: ${err.message}. The file is untouched; import it from Settings → Data & Storage.`);
    }
  }
  return ran;
}

// Runs fn with foreign key enforcement suspended (PRAGMA cannot change inside
// a transaction, so callers wrap their own transaction inside fn).
export function withForeignKeysOff(fn) {
  db.pragma('foreign_keys = OFF');
  try {
    return fn();
  } finally {
    db.pragma('foreign_keys = ON');
  }
}
