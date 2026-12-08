import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createClient } from '@libsql/client';
import { db } from '../database/db.js';
import { tursoSync } from '../database/sync/tursoSync.js';
import { Member } from '../database/models/Member.js';
import { TempStore } from '../database/models/TempStore.js';

// A local libSQL file stands in for the Turso cloud database: same client
// API, same SQL, no network needed.
const remotePath = path.join(os.tmpdir(), `ivvhoa-remote-${process.pid}-${Date.now()}.db`);
const remoteUrl = `file:${remotePath.split(path.sep).join('/')}`;
let remote;

const meta = (k) => db.prepare('SELECT value FROM _sync_meta WHERE key = ?').get(k)?.value;
const outbox = () => db.prepare('SELECT COUNT(*) c FROM _sync_outbox').get().c;

async function remoteWriteAsOtherDevice(sql, args, tbl, pk, op = 'upsert') {
  await remote.batch([
    { sql, args },
    { sql: 'INSERT INTO _changes (tbl, pk, op, origin, changed_at) VALUES (?, ?, ?, ?, ?)', args: [tbl, pk, op, 'other-device', new Date().toISOString()] }
  ], 'write');
}

beforeAll(async () => {
  tursoSync.createClient = createClient; // node client supports file: URLs
  db.prepare("INSERT OR REPLACE INTO _sync_meta (key, value) VALUES ('turso_url', ?)").run(remoteUrl);
  remote = createClient({ url: remoteUrl });
});

afterAll(() => {
  tursoSync.disconnect();
  remote.close();
  try { fs.rmSync(remotePath, { force: true }); } catch { /* Windows may keep the file locked briefly */ }
});

describe('better-sqlite3 ⇄ Turso replication', () => {
  let localMember;

  it('captures local writes in the outbox via triggers', () => {
    db.prepare('DELETE FROM _sync_outbox').run();
    localMember = Member.create({ fullName: 'Local Person', address: 'Phase 1' });
    expect(outbox()).toBe(1);
    TempStore.set('draft:x', 'k', { a: 1 });
    expect(outbox()).toBe(1); // temporary data is not captured
  });

  it('uploads existing data on first connect and mirrors schema in Turso', async () => {
    expect(tursoSync.connect()).toBe(true);
    await tursoSync.sync();
    expect(tursoSync.isBootstrapped()).toBe(true);
    expect(outbox()).toBe(0);

    const rs = await remote.execute({ sql: 'SELECT full_name FROM members WHERE id = ?', args: [localMember.id] });
    expect(rs.rows[0].full_name).toBe('Local Person');
    const tables = (await remote.execute("SELECT name FROM sqlite_master WHERE type='table'")).rows.map((r) => r.name);
    expect(tables).toEqual(expect.arrayContaining(['members', 'sessions', 'settings', '_changes']));
    expect(tables).not.toContain('temp_store');
    expect(tables).not.toContain('_sync_outbox');
  });

  it('pushes updates and deletes', async () => {
    Member.update(localMember.id, { phone: '0917' });
    await tursoSync.sync();
    expect((await remote.execute({ sql: 'SELECT phone FROM members WHERE id = ?', args: [localMember.id] })).rows[0].phone).toBe('0917');

    const temp = Member.create({ fullName: 'To Delete' });
    await tursoSync.sync();
    Member.remove(temp.id);
    await tursoSync.sync();
    expect((await remote.execute({ sql: 'SELECT COUNT(*) c FROM members WHERE id = ?', args: [temp.id] })).rows[0].c).toBe(0);
  });

  it('pulls changes made by another device without echoing them back', async () => {
    await remoteWriteAsOtherDevice(
      "INSERT INTO members (id, full_name, status, created_at, updated_at) VALUES ('remote-1', 'From Website', 'active', datetime('now'), datetime('now'))",
      [], 'members', 'remote-1'
    );
    await tursoSync.sync();
    expect(Member.findById('remote-1').full_name).toBe('From Website');
    expect(outbox()).toBe(0);

    await remoteWriteAsOtherDevice("DELETE FROM members WHERE id = 'remote-1'", [], 'members', 'remote-1', 'delete');
    await tursoSync.sync();
    expect(Member.findById('remote-1')).toBeUndefined();
  });

  it('keeps un-pushed local edits when a remote change for the same row arrives', async () => {
    const seqBefore = Number(meta('last_pulled_seq'));
    await remoteWriteAsOtherDevice('UPDATE members SET full_name = ? WHERE id = ?', ['Remote Name', localMember.id], 'members', localMember.id);
    Member.update(localMember.id, { full_name: 'Local Name' }); // pending in outbox

    await tursoSync.pull();
    expect(Member.findById(localMember.id).full_name).toBe('Local Name');
    expect(Number(meta('last_pulled_seq'))).toBeGreaterThan(seqBefore);

    await tursoSync.sync();
    expect((await remote.execute({ sql: 'SELECT full_name FROM members WHERE id = ?', args: [localMember.id] })).rows[0].full_name).toBe('Local Name');
  });

  it('reports status', () => {
    const s = tursoSync.getStatus();
    expect(s).toMatchObject({ enabled: true, bootstrapped: true, pending: 0, source: 'settings' });
    expect(s.tables).toContain('attendance');
    expect(s.tables).not.toContain('password_resets');
  });
});
