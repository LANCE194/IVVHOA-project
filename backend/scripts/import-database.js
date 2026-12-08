// Imports an AttendTrack database made by an older version into the
// database configured by DB_PATH (default: backend/database/ivgva.db).
//   npm run import-database -- "C:\path\to\old\ivgva.db"
// A safety backup of the current database is made first. The old file is
// only read.
import fs from 'fs';
import path from 'path';
import { db, runMigrations } from '../database/db.js';
import { importLegacyDatabase, looksLikeAttendTrack } from '../database/legacyImport.js';
import { backupService } from '../services/backupService.js';

const source = process.argv[2];
if (!source || !fs.existsSync(source)) {
  console.error('Usage: npm run import-database -- <path to old ivgva.db>');
  process.exit(1);
}
if (path.resolve(source) === path.resolve(db.name)) {
  console.error('That is the current database itself.');
  process.exit(1);
}
if (!looksLikeAttendTrack(source)) {
  console.error('That file is not an AttendTrack database.');
  process.exit(1);
}

runMigrations();
const safety = await backupService.snapshot('pre-database-import');
console.log(`Safety backup: ${safety}`);
const report = importLegacyDatabase(db, source);
for (const [table, t] of Object.entries(report.tables)) {
  console.log(`  ${table.padEnd(14)} imported ${String(t.imported).padStart(4)}   skipped/already present ${t.skipped}`);
}
if (report.flaggedDefaultPasswords) {
  console.log(`${report.flaggedDefaultPasswords} account(s) still use an old default password and must change it at next login.`);
}
db.close();
