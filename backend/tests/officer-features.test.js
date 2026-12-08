import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { startTestServer } from './helpers.js';
import { db } from '../database/db.js';
import { paths } from '../config/paths.config.js';
import { importLegacyDatabase, isForeignDatabase } from '../database/legacyImport.js';
import { up as officerFeatures } from '../database/migrations/020_officer_features.js';

let t;
let admin;
let memberId;
let memberToken;

beforeAll(async () => {
  t = await startTestServer();
  admin = (await t.call('POST', '/setup', { body: { fullName: 'Admin', email: 'admin@x.ph', password: 'Strong123pass' } })).data.token;
  memberId = (await t.call('POST', '/members', { token: admin, body: { fullName: 'Reyes, Ana' } })).data.member.id;
  await t.call('POST', '/users', { token: admin, body: { role: 'member', memberId, username: 'ana.reyes', password: 'Temp1234x' } });
  const first = (await t.call('POST', '/auth/login', { body: { login: 'ana.reyes', password: 'Temp1234x' } })).data;
  memberToken = (await t.call('POST', '/auth/change-password', { token: first.token, body: { currentPassword: 'Temp1234x', newPassword: 'Mine12345' } })).data.token;
});
afterAll(() => t.close());

describe('contributions and penalty payments', () => {
  it('records contributions and shows members their own payments', async () => {
    const purpose = await t.call('POST', '/contribution-purposes', { token: admin, body: { name: 'Street lights', amount: 300 } });
    expect(purpose.status).toBe(201);
    const c = await t.call('POST', '/contributions', { token: admin, body: { memberId, amount: 300, method: 'cash', purpose: 'Street lights' } });
    expect(c.status).toBe(201);

    const p = (await t.call('POST', '/payments/penalties', { token: admin, body: { memberId, reason: 'manual', amount: 100 } })).data.penalty;
    await t.call('POST', `/payments/penalties/${p.id}/pay`, { token: admin, body: { amount: 40, method: 'gcash', referenceNo: 'GC-1' } });

    const mine = (await t.call('GET', '/me/payments', { token: memberToken })).data.payments;
    expect(mine.map((x) => [x.kind, x.amount]).sort()).toEqual([['contribution', 300], ['penalty', 40]]);
    expect(mine.find((x) => x.kind === 'contribution').description).toBe('Street lights');

    const pen = (await t.call('GET', '/me/penalties', { token: memberToken })).data;
    expect(pen.balance).toBe(60);
    expect(pen.penalties[0]).toMatchObject({ status: 'partial', amount_paid: 40 });

    // Members can't reach officer money screens.
    expect((await t.call('GET', '/contributions', { token: memberToken })).status).toBe(403);
    expect((await t.call('GET', '/treasurer-dashboard/summary', { token: memberToken })).status).toBe(403);
    expect((await t.call('GET', '/treasurer-dashboard/summary', { token: admin })).status).toBe(200);
  });

  it('waived penalties show as waived and leave the balance', async () => {
    const p = (await t.call('POST', '/payments/penalties', { token: admin, body: { memberId, reason: 'late', amount: 50 } })).data.penalty;
    await t.call('POST', `/payments/penalties/${p.id}/waive`, { token: admin, body: { reason: 'Excused' } });
    const pen = (await t.call('GET', '/me/penalties', { token: memberToken })).data;
    expect(pen.penalties.find((x) => x.id === p.id).status).toBe('waived');
    expect(pen.balance).toBe(60);
  });
});

describe('migration 020', () => {
  it('turns old payments into penalty payments and is safe to run again', () => {
    const penaltyId = db.prepare("SELECT id FROM penalties WHERE reason = 'manual'").get().id;
    const userId = db.prepare("SELECT id FROM users WHERE role = 'admin'").get().id;
    db.pragma('foreign_keys = OFF');
    db.exec(`CREATE TABLE payments (id TEXT PRIMARY KEY, penalty_id TEXT, member_id TEXT, amount REAL, method TEXT,
      reference_no TEXT, paid_at TEXT, recorded_by TEXT, notes TEXT, created_at TEXT, voided INTEGER DEFAULT 0)`);
    db.prepare("INSERT INTO payments VALUES ('old-1', ?, ?, 25, 'cash', 'OR-9', '2026-01-05 10:00:00', ?, NULL, '2026-01-05 10:00:00', 0)").run(penaltyId, memberId, userId);
    db.prepare("INSERT INTO payments VALUES ('old-2', ?, ?, 99, 'cash', NULL, '2026-01-06 10:00:00', ?, NULL, '2026-01-06 10:00:00', 1)").run(penaltyId, memberId, userId);
    db.pragma('foreign_keys = ON');

    db.transaction(() => officerFeatures(db))();
    db.transaction(() => officerFeatures(db))();

    expect(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'payments'").get()).toBeUndefined();
    expect(db.prepare("SELECT amount, reference_no, paid_by FROM penalty_payments WHERE id = 'old-1'").get())
      .toEqual({ amount: 25, reference_no: 'OR-9', paid_by: userId });
    expect(db.prepare("SELECT 1 FROM penalty_payments WHERE id = 'old-2'").get()).toBeUndefined(); // voided
  });
});

// A database exactly as the previous desktop release (main branch) left it.
function makePreviousReleaseDb(file) {
  const old = new Database(file);
  old.exec(`
    CREATE TABLE schema_migrations (filename TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO schema_migrations (filename) VALUES ('027_add_archive_files.sql'), ('028_drop_session_archives.sql');
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'secretary', 'treasurer')), member_id TEXT, is_active INTEGER NOT NULL DEFAULT 1,
      failed_login_attempts INTEGER NOT NULL DEFAULT 0, locked_until TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE members (id TEXT PRIMARY KEY, full_name TEXT NOT NULL, address TEXT, phone TEXT, email TEXT, household_id TEXT,
      status TEXT NOT NULL DEFAULT 'active', qr_code_id TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')), proxy_name TEXT);
    CREATE TABLE qr_codes (id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id), code_value TEXT NOT NULL UNIQUE,
      is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE sessions (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, scheduled_start TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', opened_at TEXT, closed_at TEXT, created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')), location TEXT, late_penalty_amount REAL, absent_penalty_amount REAL);
    CREATE TABLE penalties (id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id), session_id TEXT REFERENCES sessions(id),
      attendance_id TEXT, reason TEXT NOT NULL CHECK (reason IN ('late', 'absent', 'manual')), amount REAL NOT NULL,
      waived_by TEXT, waived_reason TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      archived INTEGER DEFAULT 0, expected_amount REAL, method TEXT, amount_paid REAL DEFAULT 0, status TEXT DEFAULT 'unpaid');
    CREATE TABLE penalty_payments (id TEXT PRIMARY KEY, penalty_id TEXT NOT NULL REFERENCES penalties(id), amount REAL NOT NULL,
      method TEXT, reference_no TEXT, paid_by TEXT, created_at TEXT DEFAULT (datetime('now')));
    CREATE TABLE contributions (id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id), amount REAL NOT NULL,
      method TEXT NOT NULL, reference_no TEXT, purpose TEXT, notes TEXT, recorded_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')), voided INTEGER NOT NULL DEFAULT 0, void_reason TEXT, voided_by TEXT,
      voided_at TEXT, expected_amount REAL);
    CREATE TABLE contribution_purposes (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, amount REAL NOT NULL, description TEXT,
      created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), archived INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE archive_files (id TEXT PRIMARY KEY, original_name TEXT NOT NULL, stored_name TEXT NOT NULL, mime_type TEXT,
      size INTEGER NOT NULL, uploaded_by TEXT, uploaded_at TEXT NOT NULL DEFAULT (datetime('now')), label TEXT);
    CREATE TABLE audit_log (id TEXT PRIMARY KEY, user_id TEXT, action TEXT NOT NULL, target_type TEXT, target_id TEXT, details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')));

    INSERT INTO users (id, email, password_hash, role) VALUES ('u-tres', 'treasurer@x.ph', '$2a$10$abcdefghijklmnopqrstuuJ7rtnYmEH8pJ0R8A5u1nZtJ3o3Z9Z9e', 'treasurer');
    INSERT INTO members (id, full_name, address, qr_code_id) VALUES ('m-old', 'Lopez, Dario', 'Zone 4-A', 'q-old');
    INSERT INTO qr_codes (id, member_id, code_value) VALUES ('q-old', 'm-old', 'm-old-cccc3333');
    INSERT INTO sessions (id, name, scheduled_start, status, created_by) VALUES ('s-old', 'Assembly', '2026-09-01T09:00', 'closed', 'u-tres');
    INSERT INTO penalties (id, member_id, session_id, reason, amount, amount_paid, status) VALUES ('p-old', 'm-old', 's-old', 'absent', 150, 50, 'partial');
    INSERT INTO penalty_payments (id, penalty_id, amount, method, paid_by) VALUES ('pp-old', 'p-old', 50, 'cash', 'u-tres');
    INSERT INTO contribution_purposes (id, name, amount) VALUES ('cp-old', 'Fiesta', 100);
    INSERT INTO contributions (id, member_id, amount, method, purpose, recorded_by) VALUES ('c-old', 'm-old', 100, 'cash', 'Fiesta', 'u-tres');
    INSERT INTO archive_files (id, original_name, stored_name, size) VALUES ('f-old', 'minutes.pdf', 'abc123storedname', 5);
    INSERT INTO audit_log (id, user_id, action) VALUES ('al-1', 'u-tres', 'contribution_create'), ('al-2', 'u-removed-long-ago', 'login');
  `);
  old.close();
}

describe('importing the previous desktop release', () => {
  it('keeps contributions, penalty payments, archive files and the full audit history', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendtrack-release-'));
    const file = path.join(dir, 'ivgva.db');
    makePreviousReleaseDb(file);
    fs.mkdirSync(path.join(dir, 'storage', 'archived-files'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'storage', 'archived-files', 'abc123storedname'), 'hello');
    expect(isForeignDatabase(file)).toBe(true);
    fs.rmSync(path.join(paths.archiveDir, 'abc123storedname'), { force: true });

    const report = importLegacyDatabase(db, file);
    for (const table of ['members', 'sessions', 'penalties', 'penalty_payments', 'contributions', 'contribution_purposes', 'archive_files']) {
      expect(report.tables[table], table).toEqual({ imported: 1, skipped: 0 });
    }
    expect(report.tables.audit_log).toEqual({ imported: 2, skipped: 0 });
    expect(report.filesCopied).toBe(1);
    expect(fs.readFileSync(path.join(paths.archiveDir, 'abc123storedname'), 'utf8')).toBe('hello');
    expect(db.prepare("SELECT status, amount_paid FROM penalties WHERE id = 'p-old'").get()).toEqual({ status: 'partial', amount_paid: 50 });
    expect(db.prepare("SELECT role, email FROM users WHERE id = 'u-tres'").get()).toEqual({ role: 'treasurer', email: 'treasurer@x.ph' });

    const files = (await t.call('GET', '/archive/files', { token: admin })).data.files;
    expect(files.map((f) => f.original_name)).toContain('minutes.pdf');
    expect(db.pragma('foreign_key_check')).toEqual([]);
  });
});
