import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startTestServer } from './helpers.js';

// Settings → User Accounts: the president can reset their own password the same
// way as the other officers' (and choose it, so no forced change afterwards).
let t;
let admin;
let me;

beforeAll(async () => {
  t = await startTestServer();
  const r = await t.call('POST', '/setup', { body: { fullName: 'Admin', email: 'admin@x.ph', password: 'Strong123pass' } });
  admin = r.data.token;
  me = r.data.user;
});
afterAll(async () => {
  process.env.PORTAL = 'all';
  delete process.env.OFFICERS_ONLINE;
  await t.close();
});

describe('resetting your own password', () => {
  it('works without a forced change, and the old password stops working', async () => {
    const r = await t.call('POST', `/users/${me.id}/reset-password`, { token: admin, body: { newPassword: 'BrandNew2026' } });
    expect(r.status).toBe(200);
    expect(r.data.user.must_change_password).toBeFalsy();

    expect((await t.call('POST', '/auth/login', { body: { login: 'admin@x.ph', password: 'Strong123pass' } })).status).toBe(401);
    const ok = await t.call('POST', '/auth/login', { body: { login: 'admin@x.ph', password: 'BrandNew2026' } });
    expect(ok.status).toBe(200);
    expect(ok.data.user.mustChangePassword).toBe(false);

    // The new password also works on the website / phone app.
    process.env.PORTAL = 'members';
    process.env.OFFICERS_ONLINE = 'true';
    expect((await t.call('POST', '/auth/login', { body: { login: 'admin@x.ph', password: 'BrandNew2026' } })).status).toBe(200);
  });

  it('refuses a weak password', async () => {
    process.env.PORTAL = 'all';
    delete process.env.OFFICERS_ONLINE;
    const token = (await t.call('POST', '/auth/login', { body: { login: 'admin@x.ph', password: 'BrandNew2026' } })).data.token;
    const r = await t.call('POST', `/users/${me.id}/reset-password`, { token, body: { newPassword: 'short' } });
    expect(r.status).toBe(400);
  });
});
