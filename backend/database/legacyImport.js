import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { listAllTables, isInternal } from './sync/tables.js';
import { paths } from '../config/paths.config.js';
import { flagLegacyDefaultPasswords } from './migrations/018_user_accounts.js';

// Brings data from a database made by another AttendTrack build (e.g. the
// earlier desktop release, with its own migration bookkeeping and no member
// logins) into the current schema.
//
// Every table both databases have is copied, using the columns both have.
// Existing rows (same primary key / unique value) are kept, and rows the
// current schema can't accept — e.g. attendance for an event that no longer
// exists — are skipped and counted. The source file is opened read-only.

// Parents before children, so foreign keys line up.
const PRIORITY = ['members', 'qr_codes', 'users', 'sessions', 'attendance', 'penalties', 'penalty_payments',
  'contribution_purposes', 'contributions', 'archive_files', 'settings', 'audit_log'];
// Bookkeeping and short-lived data that never moves between databases.
const NOT_IMPORTED = new Set(['schema_migrations', 'temp_store', 'password_resets']);

const qi = (name) => `"${String(name).replace(/"/g, '""')}"`;
const cols = (conn, table) => conn.prepare(`PRAGMA table_info(${qi(table)})`).all().map((c) => c.name);

// True when the file was made by a build whose migration bookkeeping is
// incompatible with this one (its schema_migrations has "filename").
export function isForeignDatabase(file) {
  if (!file || file === ':memory:' || !fs.existsSync(file)) return false;
  const probe = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const c = cols(probe, 'schema_migrations');
    return c.length > 0 && !c.includes('name');
  } finally {
    probe.close();
  }
}

export function looksLikeAttendTrack(file) {
  const probe = new Database(file, { readonly: true, fileMustExist: true });
  try {
    return cols(probe, 'members').includes('full_name');
  } catch {
    return false;
  } finally {
    probe.close();
  }
}

// Uploaded archive files live next to the old database (the previous desktop
// build kept them in <data folder>/storage/archived-files).
function copyArchivedFiles(db, sourcePath, names) {
  const target = paths.archiveDir;
  let copied = 0;
  for (const dir of [path.join(path.dirname(sourcePath), 'storage', 'archived-files'), path.join(path.dirname(sourcePath), 'archived-files')]) {
    if (!fs.existsSync(dir) || path.resolve(dir) === path.resolve(target)) continue;
    for (const name of names) {
      const from = path.join(dir, path.basename(name));
      const to = path.join(target, path.basename(name));
      if (fs.existsSync(from) && !fs.existsSync(to)) {
        fs.copyFileSync(from, to);
        copied += 1;
      }
    }
  }
  return copied;
}

export function importLegacyDatabase(db, sourcePath) {
  const src = new Database(sourcePath, { readonly: true, fileMustExist: true });
  const report = { tables: {}, imported: 0, skipped: 0, flaggedDefaultPasswords: 0, filesCopied: 0 };
  try {
    const srcTables = new Set(src.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
    const targets = listAllTables(db).filter((t) => !isInternal(t) && !NOT_IMPORTED.has(t) && srcTables.has(t));
    const ordered = [...PRIORITY.filter((t) => targets.includes(t)), ...targets.filter((t) => !PRIORITY.includes(t))];
    const inserted = new Map(); // table → Set(rowid) inserted by this import

    db.pragma('foreign_keys = OFF');
    try {
      db.transaction(() => {
        for (const table of ordered) {
          const targetCols = new Set(cols(db, table));
          const shared = cols(src, table).filter((c) => targetCols.has(c));
          if (!shared.length) continue;
          const list = shared.map(qi).join(', ');
          const insert = db.prepare(`INSERT OR IGNORE INTO ${qi(table)} (${list}) VALUES (${shared.map(() => '?').join(', ')})`);
          const stat = { imported: 0, skipped: 0 };
          const rowids = new Set();
          for (const row of src.prepare(`SELECT ${list} FROM ${qi(table)}`).raw().iterate()) {
            if (table === 'members') {
              const i = shared.indexOf('full_name');
              if (i >= 0 && typeof row[i] === 'string') row[i] = row[i].replace(/\s+/g, ' ').trim();
            }
            try {
              const r = insert.run(...row);
              if (r.changes) { stat.imported += 1; rowids.add(Number(r.lastInsertRowid)); } else stat.skipped += 1;
            } catch {
              stat.skipped += 1; // e.g. NOT NULL / CHECK constraint of the current schema
            }
          }
          inserted.set(table, rowids);
          report.tables[table] = stat;
        }

        // Remove imported rows whose parent row doesn't exist (repeat, since
        // removing one row can orphan another).
        for (let pass = 0; pass < 5; pass += 1) {
          let removed = 0;
          for (const v of db.pragma('foreign_key_check')) {
            if (inserted.get(v.table)?.has(Number(v.rowid))) {
              db.prepare(`DELETE FROM ${qi(v.table)} WHERE rowid = ?`).run(v.rowid);
              inserted.get(v.table).delete(Number(v.rowid));
              report.tables[v.table].imported -= 1;
              report.tables[v.table].skipped += 1;
              removed += 1;
            }
          }
          if (!removed) break;
        }

        if (srcTables.has('users')) report.flaggedDefaultPasswords = flagLegacyDefaultPasswords(db);
      })();
    } finally {
      db.pragma('foreign_keys = ON');
    }
    if (srcTables.has('archive_files') && report.tables.archive_files?.imported) {
      const names = src.prepare('SELECT stored_name FROM archive_files').all().map((r) => r.stored_name).filter(Boolean);
      report.filesCopied = copyArchivedFiles(db, sourcePath, names);
    }
  } finally {
    src.close();
  }
  for (const t of Object.values(report.tables)) {
    report.imported += t.imported;
    report.skipped += t.skipped;
  }
  return report;
}
