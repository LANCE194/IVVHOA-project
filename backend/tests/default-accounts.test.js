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
  it('the defaults are admin@ / secretary@ / treasurer@ivgva.local with the agreed passwords', () => {
    const expected = { 'admin@ivgva.local': 'ChangeMe123!', 'secretary@ivgva.local': 'Secretary123!', 'treasurer@ivgva.local': 'Treasurer123!' };
    expect(DEFAULT_OFFICERS.map((d) => d.email)).toEqual(Object.keys(expected));
    for (const d of DEFAULT_OFFICERS) expect(bcrypt.compareSync(expected[d.email], d.passwordHash)).toBe(true);
  });

  it('never stores a plain-text password in the code', () => {
    for (const d of DEFAULT_OFFICERS) {
      expect(d.password).toBeUndefined();
      expect(d.passwordHash).toMatch(/^\$2[aby]\$\d\d\$/);
    }
  });

  it('a new installation gets president, secretary and treasurer, with no password change required', () => {
    expect(User.count()).toBe(0);
    const r = ensureDefaultOfficerAccounts();
    expect(r.created).toEqual(['president', 'secretary', 'treasurer']);
    for (const d of DEFAULT_OFFICERS) {
      const u = User.findByUsername(d.username);
      expect(u.role).toBe(d.role);
      expect(u.must_change_password).toBe(0);
      expect(u.password_hash).toBe(d.passwordHash);
      expect(User.findByLogin(d.email).id).toBe(u.id); // email and short name both sign in
      expect(User.findByLogin(d.email.toUpperCase()).id).toBe(u.id);
      expect(outboxFor(u.id)).toBe(0); // not uploaded until this device joins an empty cloud
    }
    expect(seededDefaultUserIds()).toHaveLength(3);
  });

  it('does nothing on an installation that already has accounts (a deleted account stays deleted)', () => {
    const sec = User.findByUsername('secretary');
    User.updatePassword(sec.id, hashPassword('MyOwnPass99'));
    const tre = User.findByUsername('treasurer');
    db.prepare('DELETE FROM users WHERE id = ?').run(tre.id);
    expect(ensureDefaultOfficerAccounts().created).toEqual([]);
    expect(bcrypt.compareSync('MyOwnPass99', User.findByUsername('secretary').password_hash)).toBe(true);
    expect(User.findByUsername('treasurer')).toBeUndefined();
  });

  it('reset puts every officer back to the defaults (and recreates a missing one)', () => {
    const sec = User.findByUsername('secretary');
    db.prepare("UPDATE users SET failed_login_attempts = 9, locked_until = '2999-01-01', is_active = 0, must_change_password = 1 WHERE id = ?").run(sec.id);
    const report = resetDefaultOfficerAccounts();
    expect(report.map((r) => r.action)).toEqual(['reset', 'reset', 'created']);
    const after = User.findByUsername('secretary');
    expect(after.password_hash).toBe(DEFAULT_OFFICERS[1].passwordHash);
    expect(after.is_active).toBe(1);
    expect(after.locked_until).toBeNull();
    expect(after.must_change_password).toBe(0);
  });

  it('a new PC joining the cloud uses the cloud\'s officer accounts, not duplicates', async () => {
    // Pretend this device is brand new again (seeded locally).
    db.prepare('DELETE FROM users').run();
    db.prepare("DELETE FROM _sync_outbox WHERE tbl = 'users'").run();
    ensureDefaultOfficerAccounts();
    const localIds = seededDefaultUserIds();
    expect(localIds).toHaveLength(3);

    tursoSync.createClient = createClient;
    db.prepare("INSERT OR REPLACE INTO _sync_meta (key, value) VALUES ('turso_url', ?)").run(remoteUrl);
    db.prepare("DELETE FROM _sync_meta WHERE key = 'bootstrapped_url'").run();
    tursoSync.connect();
    tursoSync.refreshTables();
    await tursoSync.ensureRemoteSchema();
    const remote = createClient({ url: remoteUrl });
    await remote.batch([
      "INSERT INTO users (id, username, password_hash, role, is_active, failed_login_attempts, must_change_password, created_at, updated_at) VALUES ('cloud-pres', 'president', 'x', 'admin', 1, 0, 0, '2026-01-01', '2026-01-01')",
      "INSERT INTO members (id, full_name, status, created_at, updated_at) VALUES ('cm1', 'Cloud Member', 'active', '2026-01-01', '2026-01-01')",
      "INSERT INTO _changes (tbl, pk, op, origin, changed_at) VALUES ('users', 'cloud-pres', 'upsert', 'pc-1', '2026-01-01'), ('members', 'cm1', 'upsert', 'pc-1', '2026-01-01')"
    ], 'write');

    await tursoSync.sync();

    expect(db.prepare("SELECT id FROM users WHERE username = 'president'").all()).toEqual([{ id: 'cloud-pres' }]);
    for (const id of localIds) expect(User.findById(id)).toBeUndefined();
    const remoteRows = await remote.execute("SELECT id FROM users WHERE username = 'president'");
    expect(remoteRows.rows.map((r) => r.id)).toEqual(['cloud-pres']); // nothing duplicated upstream
    remote.close();
  });
});
