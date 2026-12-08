import { describe, it, expect, afterAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import bcrypt from 'bcryptjs';
import { createClient } from '@libsql/client';
import { db } from '../database/db.js';
import { tursoSync } from '../database/sync/tursoSync.js';
import { User } from '../database/models/User.js';
import {
  DEFAULT_OFFICERS, ensureDefaultOfficerAccounts, resetDefaultOfficerAccounts, seededDefaultUserIds
} from '../services/defaultAccounts.js';
import { hashPassword } from '../services/authService.js';

const remotePath = path.join(os.tmpdir(), `ivvhoa-remote-defaults-${process.pid}-${Date.now()}.db`);
const remoteUrl = `file:${remotePath.split(path.sep).join('/')}`;
const outboxFor = (id) => db.prepare("SELECT COUNT(*) AS c FROM _sync_outbox WHERE tbl = 'users' AND pk = ?").get(id).c;

afterAll(() => {
  tursoSync.disconnect();
  try { fs.rmSync(remotePath, { force: true }); } catch { /* locked on Windows */ }
});

describe('default officer accounts', () => {
  it('a new installation gets president, secretary and treasurer with the default passwords', () => {
    expect(User.count()).toBe(0);
    const r = ensureDefaultOfficerAccounts();
    expect(r.created).toEqual(DEFAULT_OFFICERS.map((d) => d.email));
    for (const d of DEFAULT_OFFICERS) {
      const u = User.findByEmail(d.email);
      expect(u.role).toBe(d.role);
      expect(u.must_change_password).toBe(0);
      expect(bcrypt.compareSync(d.password, u.password_hash)).toBe(true);
      expect(outboxFor(u.id)).toBe(0); // not uploaded until this device joins an empty cloud
    }
    expect(seededDefaultUserIds()).toHaveLength(3);
  });

  it('is idempotent and never overwrites a password someone changed', () => {
    const sec = User.findByEmail('secretary@ivgva.local');
    User.updatePassword(sec.id, hashPassword('MyOwnPass99'));
    const r = ensureDefaultOfficerAccounts();
    expect(r.created).toEqual([]);
    expect(bcrypt.compareSync('MyOwnPass99', User.findByEmail('secretary@ivgva.local').password_hash)).toBe(true);
    expect(User.count()).toBe(3);
  });

  it('stops forcing a password change on accounts that still use the default', () => {
    const tre = User.findByEmail('treasurer@ivgva.local');
    db.prepare('UPDATE users SET must_change_password = 1 WHERE id = ?').run(tre.id);
    const r = ensureDefaultOfficerAccounts();
    expect(r.unflagged).toEqual(['treasurer@ivgva.local']);
    expect(User.findByEmail('treasurer@ivgva.local').must_change_password).toBe(0);
  });

  it('reset puts every officer back to the defaults (and recreates a missing one)', () => {
    const sec = User.findByEmail('secretary@ivgva.local');
    db.prepare("UPDATE users SET failed_login_attempts = 9, locked_until = '2999-01-01', is_active = 0 WHERE id = ?").run(sec.id);
    const report = resetDefaultOfficerAccounts();
    expect(report.map((r) => r.action)).toEqual(['reset', 'reset', 'reset']);
    const after = User.findByEmail('secretary@ivgva.local');
    expect(bcrypt.compareSync('Secretary123!', after.password_hash)).toBe(true);
    expect(after.is_active).toBe(1);
    expect(after.locked_until).toBeNull();
  });

  it('a new PC joining the cloud uses the cloud\'s officer accounts, not duplicates', async () => {
    const localIds = seededDefaultUserIds();
    expect(localIds.length).toBeGreaterThan(0);
    // The cloud already has the officers (made on the first PC, other ids).
    tursoSync.createClient = createClient;
    db.prepare("INSERT OR REPLACE INTO _sync_meta (key, value) VALUES ('turso_url', ?)").run(remoteUrl);
    db.prepare("DELETE FROM _sync_meta WHERE key = 'bootstrapped_url'").run();
    tursoSync.connect();
    tursoSync.refreshTables();
    await tursoSync.ensureRemoteSchema();
    const remote = createClient({ url: remoteUrl });
    const hash = bcrypt.hashSync('ChangeMe123!', 4);
    await remote.batch([
      { sql: "INSERT INTO users (id, email, password_hash, role, is_active, failed_login_attempts, must_change_password, created_at, updated_at) VALUES ('cloud-pres', 'admin@ivgva.local', ?, 'admin', 1, 0, 0, '2026-01-01', '2026-01-01')", args: [hash] },
      "INSERT INTO members (id, full_name, status, created_at, updated_at) VALUES ('cm1', 'Cloud Member', 'active', '2026-01-01', '2026-01-01')",
      "INSERT INTO _changes (tbl, pk, op, origin, changed_at) VALUES ('users', 'cloud-pres', 'upsert', 'pc-1', '2026-01-01'), ('members', 'cm1', 'upsert', 'pc-1', '2026-01-01')"
    ], 'write');

    await tursoSync.sync();

    const admins = db.prepare("SELECT id FROM users WHERE email = 'admin@ivgva.local'").all();
    expect(admins).toEqual([{ id: 'cloud-pres' }]);
    for (const id of localIds) expect(User.findById(id)).toBeUndefined();
    const remoteAdmins = await remote.execute("SELECT id FROM users WHERE email = 'admin@ivgva.local'");
    expect(remoteAdmins.rows.map((r) => r.id)).toEqual(['cloud-pres']); // nothing duplicated upstream
    // The officers the cloud lacked are added (and uploaded) afterwards.
    const r = ensureDefaultOfficerAccounts();
    expect(r.created.sort()).toEqual(['secretary@ivgva.local', 'treasurer@ivgva.local']);
    remote.close();
  });
});
