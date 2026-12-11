import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startTestServer } from './helpers.js';
import { User } from '../database/models/User.js';
import { DEFAULT_OFFICERS } from '../services/defaultAccounts.js';
import { hashPassword } from '../services/authService.js';

// Website / phone app with OFFICERS_ONLINE=true: members AND officers sign in;
// server-level controls stay on the desktop app; factory passwords don't work.
let t;
let admin;
const online = () => { process.env.PORTAL = 'members'; process.env.OFFICERS_ONLINE = 'true'; };

beforeAll(async () => {
  t = await startTestServer();
  admin = (await t.call('POST', '/setup', { body: { fullName: 'Admin', email: 'admin@x.ph', password: 'Strong123pass' } })).data.token;
  const m = (await t.call('POST', '/members', { token: admin, body: { fullName: 'Reyes, Ana' } })).data;
  expect(m).toBeTruthy();
});
afterAll(async () => {
  process.env.PORTAL = 'all';
  delete process.env.OFFICERS_ONLINE;
  await t.close();
});

describe('officers on the website and phone app (OFFICERS_ONLINE)', () => {
  it('without the flag, the member website still refuses officers', async () => {
    process.env.PORTAL = 'members';
    delete process.env.OFFICERS_ONLINE;
    const r = await t.call('POST', '/auth/login', { body: { login: 'admin@x.ph', password: 'Strong123pass' } });
    expect(r.status).toBe(403);
    expect(r.data.code).toBe('WRONG_PORTAL');
  });

  it('with the flag, officers sign in and can work', async () => {
    online();
    expect((await t.call('GET', '/health')).data).toMatchObject({ portal: 'members', roles: ['admin', 'secretary', 'treasurer', 'member'] });
    const r = await t.call('POST', '/auth/login', { body: { login: 'admin@x.ph', password: 'Strong123pass' } });
    expect(r.status).toBe(200);
    const token = r.data.token;
    expect((await t.call('GET', '/members', { token })).status).toBe(200);
    const created = await t.call('POST', '/members', { token, body: { fullName: 'Cruz, Ben' } });
    expect(created.status).toBeLessThan(300);
  });

  it('first-run setup and the scheduler stay on the desktop app', async () => {
    online();
    expect((await t.call('GET', '/setup/status')).data.needsSetup).toBe(false);
    expect((await t.call('POST', '/setup', { body: { fullName: 'X', email: 'x@x.ph', password: 'Strong123pass' } })).status).toBe(403);
  });

  it('cloud-link, restore and delete-everything are desktop-only', async () => {
    online();
    const token = (await t.call('POST', '/auth/login', { body: { login: 'admin@x.ph', password: 'Strong123pass' } })).data.token;
    for (const [method, url] of [['PUT', '/sync/config'], ['POST', '/backup/import'], ['POST', '/backup/import-database'], ['DELETE', '/members'], ['DELETE', '/sessions']]) {
      const r = await t.call(method, url, { token, body: {} });
      expect(r.status, `${method} ${url}`).toBe(403);
      expect(r.data.code).toBe('DESKTOP_ONLY');
    }
    // Reading the sync status is still fine.
    expect((await t.call('GET', '/sync/status', { token })).status).toBe(200);
  });

  it('an officer with the public factory password is refused online, but not on the desktop', async () => {
    const d = DEFAULT_OFFICERS.find((o) => o.role === 'secretary');
    User.create({ email: 'sec.default@x.ph', username: 'sec.default', passwordHash: d.passwordHash, role: 'secretary', fullName: 'Sec' });
    online();
    const r = await t.call('POST', '/auth/login', { body: { login: 'sec.default', password: 'Secretary123!' } });
    expect(r.status).toBe(403);
    expect(r.data.code).toBe('DEFAULT_PASSWORD_ONLINE');
    // A wrong password still gets the plain answer.
    expect((await t.call('POST', '/auth/login', { body: { login: 'sec.default', password: 'nope' } })).status).toBe(401);

    process.env.PORTAL = 'officers';
    delete process.env.OFFICERS_ONLINE;
    expect((await t.call('POST', '/auth/login', { body: { login: 'sec.default', password: 'Secretary123!' } })).status).toBe(200);

    // After choosing an own password, the officer can sign in online.
    const id = User.findByUsername('sec.default').id;
    User.updatePassword(id, hashPassword('MyOwnPass2026'), { mustChange: false });
    online();
    expect((await t.call('POST', '/auth/login', { body: { login: 'sec.default', password: 'MyOwnPass2026' } })).status).toBe(200);
  });
});
