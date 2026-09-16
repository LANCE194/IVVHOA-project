import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import XLSX from 'xlsx';
import { dbConfig } from '../config/db.config.js';
import { storageConfig } from '../config/storage.config.js';
import { db } from '../database/db.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import { offlineQueueBatch } from '../middleware/offlineQueue.js';
import { Attendance } from '../database/models/Attendance.js';
import { Member } from '../database/models/Member.js';
import { penaltyEngine } from '../services/penaltyEngine.js';

const storageRoot = storageConfig.root;
const backupDir = path.join(storageRoot, 'backups');
if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });

// Uploaded restore files land here temporarily before being validated and
// imported — never written directly over the live database.
const uploadTmpDir = path.join(backupDir, 'tmp-uploads');
if (!fs.existsSync(uploadTmpDir)) fs.mkdirSync(uploadTmpDir, { recursive: true });
const upload = multer({ dest: uploadTmpDir, limits: { fileSize: 500 * 1024 * 1024 } });

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin']));

// Excel sheet names can't exceed 31 characters and can't contain
// : \ / ? * [ ] — table names in this schema are short and clean today,
// but this keeps export from silently throwing if that ever changes.
function safeSheetName(name) {
  return name.replace(/[:\\/?*[\]]/g, '_').slice(0, 31);
}

// Every real table in the database. sqlite_% internal tables
// (sqlite_sequence, sqlite_master, etc.) are excluded — not app data.
// Nothing here is hardcoded to a specific table list, so this — and the
// export/import below — stay correct automatically as the schema evolves.
function listTables() {
  return db.prepare(`
    SELECT name FROM sqlite_master
    WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
    ORDER BY name
  `).all().map((r) => r.name);
}

// Builds an in-memory .xlsx workbook, one sheet per table, and returns it
// as a Buffer ready to send. Every table gets a sheet — even an empty one
// (using its real column names via PRAGMA table_info) — so a restore
// knows the table existed and should be cleared, not left with old data.
function buildWorkbookBuffer() {
  const workbook = XLSX.utils.book_new();
  for (const table of listTables()) {
    const rows = db.prepare(`SELECT * FROM ${table}`).all();
    const columns = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
    const sheet = XLSX.utils.json_to_sheet(rows, { header: columns });
    XLSX.utils.book_append_sheet(workbook, sheet, safeSheetName(table));
  }
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

// Snapshots the SQLite file to storage/backups with a timestamp. This
// stays a raw .db file on purpose — it's an internal safety snapshot
// (scheduled auto-backups, and the pre-import rollback point below),
// never downloaded by a user, so there's no reason to pay the .xlsx
// conversion cost here. The user-facing formats are /export and /import.
router.post('/run', (req, res) => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const destPath = path.join(backupDir, `ivgva-backup-${timestamp}.db`);
  fs.copyFileSync(dbConfig.path, destPath);
  AuditLog.record({ userId: req.user.id, action: 'backup_run', details: { destPath } });
  res.json({ message: 'Backup created.', path: destPath });
});

router.get('/list', (req, res) => {
  const files = fs.readdirSync(backupDir).filter((f) => f.endsWith('.db')).sort().reverse();
  res.json({ backups: files });
});

// Downloads a full data export as a single .xlsx workbook — one sheet
// per table — instead of the raw database file. This is the "Export"
// action: openable directly in Excel/Sheets, and re-importable via
// /import below to recover it.
router.get('/export', (req, res) => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  try {
    const buffer = buildWorkbookBuffer();
    AuditLog.record({ userId: req.user.id, action: 'backup_export' });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="ivgva-backup-${timestamp}.xlsx"`);
    res.send(buffer);
  } catch (err) {
    console.error('Backup export failed:', err);
    // res.download()'s old failure handling is preserved here in spirit:
    // if something breaks before we've written the response, say so
    // instead of letting the browser's fetch hang until it times out.
    if (!res.headersSent) {
      res.status(500).json({ error: 'Backup export failed. Check the server log for details.' });
    }
  }
});

// Restores the database from an uploaded .xlsx export — the "Import"
// action. Order matters here:
//   1. Validate a file was actually attached.
//   2. Audit-log the attempt.
//   3. Copy the CURRENT live .db file to a timestamped safety backup
//      first (unchanged from before) — a bad/wrong upload can always be
//      undone by restoring this file manually.
//   4. Parse the workbook and keep only sheets whose name matches a real
//      table — anything else (a stray sheet, a renamed table from an
//      older export) is ignored rather than guessed at.
//   5. Foreign keys are turned off for the duration of the import so
//      tables can be cleared and reloaded in any order — this app uses
//      uuid primary keys, not autoincrement, so there's no sequence
//      state that needs preserving.
//   6. Everything runs inside one transaction: each sheet's table is
//      cleared and its rows re-inserted using whatever columns are
//      actually present on that row, so a table that gained an optional
//      column since the export was taken still imports cleanly. If any
//      sheet fails, the whole import rolls back rather than leaving the
//      database half-restored.
// Unlike the old raw-file swap, this never closes the database
// connection, so there's no app restart required afterward.
router.post('/import', upload.single('backupFile'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No backup file was uploaded.' });
  }

  const uploadedPath = req.file.path;

  try {
    AuditLog.record({
      userId: req.user.id,
      action: 'backup_import_attempted',
      details: { originalName: req.file.originalname }
    });

    const safetyTimestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safetyPath = path.join(backupDir, `pre-import-safety-${safetyTimestamp}.db`);
    fs.copyFileSync(dbConfig.path, safetyPath);

    const workbook = XLSX.readFile(uploadedPath);
    const knownTables = new Set(listTables());
    const sheetsToImport = workbook.SheetNames.filter((name) => knownTables.has(name));

    if (sheetsToImport.length === 0) {
      throw new Error('This file has no sheets matching a known table — is it an IVGVA export?');
    }

    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN');
    try {
      for (const table of sheetsToImport) {
        const rows = XLSX.utils.sheet_to_json(workbook.Sheets[table], { defval: null });
        db.prepare(`DELETE FROM ${table}`).run();
        if (rows.length === 0) continue;

        const columns = Object.keys(rows[0]);
        const placeholders = columns.map(() => '?').join(', ');
        const insert = db.prepare(
          `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`
        );
        for (const row of rows) {
          insert.run(...columns.map((c) => row[c]));
        }
      }
      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }

    fs.unlinkSync(uploadedPath);

    res.json({
      message: 'Backup imported successfully.',
      safetyBackupCreated: path.basename(safetyPath),
      importedTables: sheetsToImport,
      requiresRestart: false
    });
  } catch (err) {
    if (fs.existsSync(uploadedPath)) {
      try { fs.unlinkSync(uploadedPath); } catch { /* ignore */ }
    }
    res.status(500).json({ error: err.message || 'Import failed.' });
  }
});

// Syncs queued offline scans (see middleware/offlineQueue.js for the contract).
router.post('/sync', offlineQueueBatch(async (scan, user) => {
  const { sessionId, qrValue, type } = scan;
  const member = Member.findByQrValue(qrValue);
  if (!member) throw new Error('No member matches this QR code.');

  if (type === 'check-out') {
    const record = Attendance.checkOut({ sessionId, memberId: member.id, recordedBy: user.id });
    if (!record) throw new Error('Member has not checked in to this session yet.');
    return record;
  }

  const record = Attendance.checkIn({ sessionId, memberId: member.id, status: 'present', recordedBy: user.id });
  penaltyEngine.chargeForAttendance(record);
  return record;
}));

export default router;