import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { startTestServer } from './helpers.js';
import { db } from '../database/db.js';
import { importLegacyDatabase, isForeignDatabase } from '../database/legacyImport.js';

let t;
let admin;

beforeAll(async () => {
  t = await startTestServer();
  admin = (await t.call('POST', '/setup', { body: { fullName: 'Admin', email: 'admin@x.ph', password: 'Strong123pass' } })).data.token;
});
afterAll(() => t.close());

async function signInAndChange(login, temp, next = 'Mine12345') {
  const first = await t.call('POST', '/auth/login', { body: { login, password: temp } });
  expect(first.status).toBe(200);
  expect(first.data.user.mustChangePassword).toBe(true);
  return (await t.call('POST', '/auth/change-password', { token: first.data.token, body: { currentPassword: temp, newPassword: next } })).data;
}

describe('member logins', () => {
  it('creates logins for every member, with usernames from their names', async () => {
    for (const fullName of ['Santos, Ramon M. Jr.', 'Santos, Ramon M. Sr.', 'Dela Cruz, Juan']) {
      await t.call('POST', '/members', { token: admin, body: { fullName } });
    }
    const r = await t.call('POST', '/users/member-logins', { token: admin, body: {} });
    expect(r.status).toBe(201);
    expect(r.data.created.map((c) => c.username).sort()).toEqual(['juan.delacruz', 'ramon.santos', 'ramon.santos2']);
    expect(r.data.created.every((c) => /^[A-Za-z]{6}\d{4}$/.test(c.password))).toBe(true);

    const again = await t.call('POST', '/users/member-logins', { token: admin, body: {} });
    expect(again.data.created).toHaveLength(0);
  });

  it('lets a member sign in with the username, change the password and see their portal', async () => {
    const users = (await t.call('GET', '/users', { token: admin })).data.users;
    const juan = users.find((u) => u.username === 'juan.delacruz');
    expect(juan.email).toBeNull();
    const temp = 'Temp1234x';
    await t.call('POST', `/users/${juan.id}/reset-password`, { token: admin, body: { newPassword: temp } });

    const blocked = await t.call('POST', '/auth/login', { body: { login: 'juan.delacruz', password: temp } });
    expect((await t.call('GET', '/me/attendance', { token: blocked.data.token })).status).toBe(403);

    const { token, user } = await signInAndChange('JUAN.DelaCruz', temp);
    expect(user).toMatchObject({ role: 'member', username: 'juan.delacruz', fullName: 'Dela Cruz, Juan', mustChangePassword: false });
    expect((await t.call('GET', '/me/attendance', { token })).status).toBe(200);
    expect((await t.call('GET', '/me/qr', { token })).status).toBe(200);
    expect((await t.call('GET', '/members', { token })).status).toBe(403);
  });

  it('generates a username for a single member account without email', async () => {
    const { member } = (await t.call('POST', '/members', { token: admin, body: { fullName: 'Reyes, Ana' } })).data;
    const r = await t.call('POST', '/users', { token: admin, body: { role: 'member', memberId: member.id, password: 'Temp1234x' } });
    expect(r.status).toBe(201);
    expect(r.data.user.username).toBe('ana.reyes');
  });

  it('validates usernames and keeps email logins working', async () => {
    const bad = await t.call('POST', '/users', { token: admin, body: { role: 'secretary', username: 'a b', password: 'Temp1234x' } });
    expect(bad.status).toBe(400);
    const none = await t.call('POST', '/users', { token: admin, body: { role: 'secretary', password: 'Temp1234x' } });
    expect(none.status).toBe(400);
    const taken = await t.call('POST', '/users', { token: admin, body: { role: 'secretary', username: 'ana.reyes', password: 'Temp1234x' } });
    expect(taken.status).toBe(409);
    expect((await t.call('POST', '/auth/login', { body: { email: 'admin@x.ph', password: 'Strong123pass' } })).status).toBe(200);
  });
});

// A database shaped like the previous desktop release: its own migration
// bookkeeping, no 'member' role, no guests table, extra contributions table.
function makePreviousVersionDb(file) {
  const old = new Database(file);
  old.exec(`
    CREATE TABLE schema_migrations (filename TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO schema_migrations (filename) VALUES ('028_drop_session_archives.sql');
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'secretary', 'treasurer')), member_id TEXT, is_active INTEGER NOT NULL DEFAULT 1,
      failed_login_attempts INTEGER NOT NULL DEFAULT 0, locked_until TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE members (id TEXT PRIMARY KEY, full_name TEXT NOT NULL, address TEXT, phone TEXT, email TEXT, household_id TEXT,
      status TEXT NOT NULL DEFAULT 'active', qr_code_id TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')), proxy_name TEXT);
    CREATE TABLE qr_codes (id TEXT PRIMARY KEY, member_id TEXT NOT NULL, code_value TEXT NOT NULL UNIQUE, is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE attendance (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, member_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'present',
      check_in_time TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE contributions (id TEXT PRIMARY KEY, member_id TEXT, amount REAL);
    INSERT INTO users (id, email, password_hash, role) VALUES ('u-old', 'old-admin@x.ph', '$2a$10$abcdefghijklmnopqrstuuJ7rtnYmEH8pJ0R8A5u1nZtJ3o3Z9Z9e', 'admin');
    INSERT INTO members (id, full_name, address, qr_code_id) VALUES ('m-1', 'Bautista, Liza\t', 'Zone 4-A', 'q-1'), ('m-2', 'Castro, Nena', 'Zone 4-A', 'q-2');
    INSERT INTO qr_codes (id, member_id, code_value) VALUES ('q-1', 'm-1', 'm-1-aaaa1111'), ('q-2', 'm-2', 'm-2-bbbb2222');
    INSERT INTO attendance (id, session_id, member_id) VALUES ('a-1', 'deleted-session', 'm-1');
  `);
  old.close();
}

describe('importing a previous version database', () => {
  it('copies members, QR codes and accounts; drops orphans; leaves the file alone', async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'attendtrack-old-')), 'ivgva.db');
    makePreviousVersionDb(file);
    expect(isForeignDatabase(file)).toBe(true);
    const before = fs.readFileSync(file);

    const report = importLegacyDatabase(db, file);
    expect(report.tables.members.imported).toBe(2);
    expect(report.tables.qr_codes.imported).toBe(2);
    expect(report.tables.users.imported).toBe(1);
    expect(report.tables.attendance).toEqual({ imported: 0, skipped: 1 });
    expect(fs.readFileSync(file).equals(before)).toBe(true);

    const { members } = (await t.call('GET', '/members', { token: admin })).data;
    expect(members.map((m) => m.full_name)).toContain('Bautista, Liza');
    // Printed QR passes keep working.
    expect(db.prepare("SELECT member_id FROM qr_codes WHERE code_value = 'm-2-bbbb2222'").get().member_id).toBe('m-2');
    // Importing again adds nothing.
    expect(importLegacyDatabase(db, file).imported).toBe(0);
  });

  it('sets an old-format database aside at startup and imports it', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendtrack-boot-'));
    const file = path.join(dir, 'ivgva.db');
    makePreviousVersionDb(file);
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
      const { db, runMigrations } = await import('./database/db.js');
      runMigrations();
      console.log('COUNTS', JSON.stringify({
        members: db.prepare('SELECT COUNT(*) c FROM members').get().c,
        users: db.prepare('SELECT COUNT(*) c FROM users').get().c,
        memberRole: db.prepare("SELECT sql FROM sqlite_master WHERE name = 'users'").get().sql.includes("'member'")
      }));
    `], { cwd: path.resolve(__dirname, '..'), env: { ...process.env, DB_PATH: file, STORAGE_DIR: path.join(dir, 'storage') }, encoding: 'utf8' });
    const counts = JSON.parse(out.split('COUNTS ')[1]);
    expect(counts).toEqual({ members: 2, users: 1, memberRole: true });
    const kept = fs.readdirSync(dir).filter((f) => f.startsWith('ivgva.previous-version-') && f.endsWith('.db'));
    expect(kept).toHaveLength(1);
  });
});

describe('website for members, desktop for officers', () => {
  const setPortal = (v) => { process.env.PORTAL = v; };
  afterAll(() => setPortal('all'));

  it('the member website refuses officer logins and existing officer tokens', async () => {
    const memberLogin = (await t.call('GET', '/users', { token: admin })).data.users.find((u) => u.username === 'ana.reyes');
    await t.call('POST', `/users/${memberLogin.id}/reset-password`, { token: admin, body: { newPassword: 'Temp1234x' } });

    setPortal('members');
    const health = (await t.call('GET', '/health')).data;
    expect(health).toMatchObject({ portal: 'members', roles: ['member'] });

    const officer = await t.call('POST', '/auth/login', { body: { login: 'admin@x.ph', password: 'Strong123pass' } });
    expect(officer.status).toBe(403);
    expect(officer.data.code).toBe('WRONG_PORTAL');
    // Wrong password gives the normal answer (no hint that it's an officer).
    expect((await t.call('POST', '/auth/login', { body: { login: 'admin@x.ph', password: 'nope' } })).status).toBe(401);
    // A token issued before can't reach officer data either.
    expect((await t.call('GET', '/members', { token: admin })).data.code).toBe('WRONG_PORTAL');

    const member = await t.call('POST', '/auth/login', { body: { login: 'ana.reyes', password: 'Temp1234x' } });
    expect(member.status).toBe(200);
  });

  it('setup is never offered on the member website', async () => {
    setPortal('members');
    const status = (await t.call('GET', '/setup/status')).data;
    expect(status.needsSetup).toBe(false);
    expect((await t.call('POST', '/setup', { body: { fullName: 'Intruder', email: 'x@x.ph', password: 'Strong123pass' } })).status).toBe(403);
  });

  it('the officers’ desktop app refuses member logins', async () => {
    setPortal('officers');
    const member = await t.call('POST', '/auth/login', { body: { login: 'ana.reyes', password: 'Temp1234x' } });
    expect(member.status).toBe(403);
    expect(member.data.error).toMatch(/member website/);
    expect((await t.call('POST', '/auth/login', { body: { login: 'admin@x.ph', password: 'Strong123pass' } })).status).toBe(200);
  });
});
