import { describe, it, expect, afterAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createClient } from '@libsql/client';
import { db } from '../database/db.js';
import { tursoSync } from '../database/sync/tursoSync.js';
import { User } from '../database/models/User.js';

// A brand-new device (or a fresh web server with an empty disk) must download
// the existing cloud data instead of asking for first-run setup.
const remotePath = path.join(os.tmpdir(), `ivvhoa-remote-boot-${process.pid}-${Date.now()}.db`);
const remoteUrl = `file:${remotePath.split(path.sep).join('/')}`;

afterAll(() => {
  tursoSync.disconnect();
  try { fs.rmSync(remotePath, { force: true }); } catch { /* locked on Windows */ }
});

describe('bootstrap on an empty device', () => {
  it('downloads accounts and data from Turso', async () => {
    // Prepare "the cloud" as if another device had already been syncing.
    tursoSync.createClient = createClient;
    db.prepare("INSERT OR REPLACE INTO _sync_meta (key, value) VALUES ('turso_url', ?)").run(remoteUrl);
    tursoSync.connect();
    tursoSync.refreshTables();
    await tursoSync.ensureRemoteSchema();
    const remote = createClient({ url: remoteUrl });
    await remote.batch([
      "INSERT INTO users (id, email, password_hash, role, is_active, failed_login_attempts, must_change_password, created_at, updated_at) VALUES ('u1', 'admin@hoa.ph', 'x', 'admin', 1, 0, 0, '2026-01-01', '2026-01-01')",
      "INSERT INTO members (id, full_name, status, created_at, updated_at) VALUES ('m1', 'Cloud Member', 'active', '2026-01-01', '2026-01-01')",
      "INSERT INTO _changes (tbl, pk, op, origin, changed_at) VALUES ('users', 'u1', 'upsert', 'device-a', '2026-01-01'), ('members', 'm1', 'upsert', 'device-a', '2026-01-01')"
    ], 'write');
    remote.close();

    expect(User.count()).toBe(0);
    expect(tursoSync.isBootstrapped()).toBe(false);

    await tursoSync.sync();

    expect(tursoSync.isBootstrapped()).toBe(true);
    expect(User.findByEmail('admin@hoa.ph').role).toBe('admin');
    expect(db.prepare("SELECT full_name FROM members WHERE id = 'm1'").get().full_name).toBe('Cloud Member');
    expect(db.prepare('SELECT COUNT(*) c FROM _sync_outbox').get().c).toBe(0); // nothing echoed back
    expect(Number(db.prepare("SELECT value FROM _sync_meta WHERE key = 'last_pulled_seq'").get().value)).toBe(2);
  });
});
