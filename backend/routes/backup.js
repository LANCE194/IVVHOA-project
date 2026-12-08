import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import XLSX from 'xlsx';
import { paths } from '../config/paths.config.js';
import { db } from '../database/db.js';
import { listDataTables } from '../database/sync/tables.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { Attendance } from '../database/models/Attendance.js';
import { Member } from '../database/models/Member.js';
import { Session } from '../database/models/Session.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import { offlineQueueBatch } from '../middleware/offlineQueue.js';
import { penaltyEngine } from '../services/penaltyEngine.js';
import { backupService } from '../services/backupService.js';
import { checkInStatus } from '../utils/time.js';
import { importLegacyDatabase, looksLikeAttendTrack } from '../database/legacyImport.js';
import { verifyCheckIn, FaceError } from '../services/faceService.js';
import { tursoSync } from '../database/sync/tursoSync.js';

// Uploaded restore files are temporary: they land in the tmp-uploads folder,
// are validated and imported, then deleted (the janitor removes leftovers).
const upload = multer({ dest: paths.uploadTmpDir, limits: { fileSize: 100 * 1024 * 1024 } });

const router = Router();
router.use(authGuard);

// Excel sheet names can't exceed 31 characters or contain : \ / ? * [ ]
function safeSheetName(name) {
  return name.replace(/[:\\/?*[\]]/g, '_').slice(0, 31);
}

// One sheet per permanent data table. Internal bookkeeping (_sync_*,
// schema_migrations) and temporary data are never exported or imported —
// importing another device's sync state would corrupt replication.
function buildWorkbookBuffer() {
  const workbook = XLSX.utils.book_new();
  for (const table of listDataTables(db)) {
    const rows = db.prepare(`SELECT * FROM "${table}"`).all();
    const columns = db.prepare(`PRAGMA table_info("${table}")`).all().map((c) => c.name);
    const sheet = XLSX.utils.json_to_sheet(rows, { header: columns });
    XLSX.utils.book_append_sheet(workbook, sheet, safeSheetName(table));
  }
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

// Internal safety snapshot (consistent copy via SQLite's backup API).
router.post('/run', roleCheck(['admin']), async (req, res) => {
  try {
    const destPath = await backupService.snapshot();
    backupService.prune();
    AuditLog.record({ userId: req.user.id, action: 'backup_run', details: { file: path.basename(destPath) } });
    res.json({ message: 'Backup created.', file: path.basename(destPath) });
  } catch (err) {
    res.status(500).json({ error: `Backup failed: ${err.message}` });
  }
});

router.get('/list', roleCheck(['admin']), (req, res) => {
  res.json({ backups: backupService.list(), folder: paths.backupDir });
});

// Full data export as an .xlsx workbook (re-importable via /import).
router.get('/export', roleCheck(['admin']), (req, res) => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  try {
    const buffer = buildWorkbookBuffer();
    AuditLog.record({ userId: req.user.id, action: 'backup_export' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="ivvhoa-backup-${timestamp}.xlsx"`);
    res.send(buffer);
  } catch (err) {
    console.error('Backup export failed:', err);
    if (!res.headersSent) res.status(500).json({ error: 'Backup export failed. Check the server log for details.' });
  }
});

// Restores data from an uploaded .xlsx export:
//  1. safety snapshot of the current database first,
//  2. only sheets that match a real data table are used,
//  3. everything runs in one transaction — any failure rolls back completely.
// The changes flow through the sync triggers, so a restore also propagates
// to Turso and the other devices.
// Imports members, QR codes, accounts and records from an AttendTrack
// database file (.db) made by an older version — e.g. the previous desktop
// app's data\ivgva.db. Existing data is kept; a safety backup is taken first.
router.post('/import-database', roleCheck(['admin']), upload.single('database'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose an AttendTrack .db file.' });
  try {
    let valid = false;
    try { valid = looksLikeAttendTrack(req.file.path); } catch { valid = false; }
    if (!valid) return res.status(400).json({ error: 'That file is not an AttendTrack database.' });
    const safety = await backupService.snapshot('pre-database-import');
    const report = importLegacyDatabase(db, req.file.path);
    AuditLog.record({ userId: req.user.id, action: 'database_import', targetType: 'backup', targetId: 'database', details: { file: req.file.originalname, imported: report.imported } });
    tursoSync.schedulePush();
    res.json({ report, safetyBackup: path.basename(safety) });
  } catch (err) {
    res.status(400).json({ error: `Import failed: ${err.message}` });
  } finally {
    fs.rm(req.file.path, { force: true }, () => {});
  }
});

router.post('/import', roleCheck(['admin']), upload.single('backupFile'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No backup file was uploaded.' });
  const uploadedPath = req.file.path;

  try {
    AuditLog.record({ userId: req.user.id, action: 'backup_import_attempted', details: { originalName: req.file.originalname } });
    const safetyPath = await backupService.snapshot('pre-import-safety');

    const workbook = XLSX.readFile(uploadedPath);
    const knownTables = new Set(listDataTables(db));
    const sheetsToImport = workbook.SheetNames.filter((name) => knownTables.has(name));
    if (sheetsToImport.length === 0) {
      throw new Error('This file has no sheets matching a known table — is it an AttendTrack export?');
    }

    db.pragma('foreign_keys = OFF');
    try {
      db.transaction(() => {
        for (const table of sheetsToImport) {
          const tableCols = new Set(db.prepare(`PRAGMA table_info("${table}")`).all().map((c) => c.name));
          const rows = XLSX.utils.sheet_to_json(workbook.Sheets[table], { defval: null });
          db.prepare(`DELETE FROM "${table}"`).run();
          if (rows.length === 0) continue;
          const columns = Object.keys(rows[0]).filter((c) => tableCols.has(c));
          const insert = db.prepare(
            `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`
          );
          for (const row of rows) insert.run(...columns.map((c) => row[c]));
        }
      })();
    } finally {
      db.pragma('foreign_keys = ON');
    }

    res.json({
      message: 'Backup imported successfully.',
      safetyBackupCreated: path.basename(safetyPath),
      importedTables: sheetsToImport,
      requiresRestart: false
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Import failed.' });
  } finally {
    fs.rm(uploadedPath, { force: true }, () => {});
  }
});

// Replays scans queued while a scanning device was offline (temporary data
// kept in the browser until it reaches the server). Uses the same rules as
// live scanning: session must be open, late/on-time from the time-in window
// at the moment the scan was taken.
router.post('/sync', roleCheck(['admin', 'secretary']), offlineQueueBatch(async (scan, user) => {
  const { sessionId, qrValue, type, clientTimestamp } = scan || {};
  const session = Session.findById(sessionId);
  if (!session) throw new Error('Session not found.');
  if (session.status !== 'open') throw new Error(`Session is ${session.status}, not open for scanning.`);
  const member = Member.findByQrValue(String(qrValue || '').trim());
  if (!member) throw new Error('No member matches this QR code.');

  if (type === 'check-out') {
    const record = Attendance.checkOut({ sessionId, memberId: member.id, recordedBy: user.id });
    if (!record) throw new Error('Member has not checked in to this session yet.');
    return { attendance: record, member: { id: member.id, fullName: member.full_name } };
  }

  if (member.status !== 'active') throw new Error('Member is not active.');
  if (Attendance.findOne(sessionId, member.id)?.check_in_at) {
    return { attendance: Attendance.findOne(sessionId, member.id), member: { id: member.id, fullName: member.full_name }, already: true };
  }
  // Offline scans carry the face captured at the time; it is checked now.
  let verification;
  try {
    verification = verifyCheckIn(member, scan.face, { allowOverride: false });
  } catch (err) {
    if (err instanceof FaceError) throw new Error(err.message);
    throw err;
  }
  const scannedAt = Number.isFinite(Date.parse(clientTimestamp)) ? Date.parse(clientTimestamp) : Date.now();
  const status = checkInStatus(session, Math.min(scannedAt, Date.now()));
  const record = Attendance.checkIn({ sessionId, memberId: member.id, status, recordedBy: user.id, verification });
  AuditLog.record({ userId: user.id, action: 'attendance_check_in', targetType: 'attendance', targetId: record.id, details: { sessionId, memberId: member.id, status, offline: true, attendee: verification.attendeeType, verifiedBy: verification.verifiedBy } });
  const penalty = penaltyEngine.chargeForAttendance(record);
  return { attendance: record, member: { id: member.id, fullName: member.full_name }, status, penalty };
}));

export default router;
