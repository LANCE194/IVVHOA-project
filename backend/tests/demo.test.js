import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startTestServer } from './helpers.js';
import { seedDemo, DEMO_ACCOUNTS, DEMO_PASSWORD } from '../services/demo.js';

// The visitor demo (demo-server.mjs) sets these; read at request time.
process.env.DEMO_MODE = 'true';
process.env.PORTAL = 'all';

let t;
const tokens = {};
beforeAll(async () => {
  expect(seedDemo().seeded).toBe(true);
  t = await startTestServer();
  for (const a of DEMO_ACCOUNTS) {
    const r = await t.call('POST', '/auth/login', { body: { login: a.username, password: DEMO_PASSWORD } });
    tokens[a.role] = r.data;
  }
});
afterAll(async () => {
  await t.close();
  delete process.env.DEMO_MODE;
  delete process.env.PORTAL;
});

describe('visitor demo', () => {
  it('seeds only once', () => {
    expect(seedDemo().seeded).toBe(false);
  });

  it('the login screen gets the visitor accounts', async () => {
    const h = await t.call('GET', '/health');
    expect(h.data.demo).toBe(true);
    expect(h.data.demoAccounts.map((a) => a.username)).toEqual(['visitor.president', 'visitor.secretary', 'visitor.treasurer', 'visitor.member']);
  });

  it('every visitor account signs in on the website, with no password change', () => {
    for (const a of DEMO_ACCOUNTS) {
      expect(tokens[a.role].user, a.username).toBeTruthy();
      expect(tokens[a.role].user.role).toBe(a.role);
      expect(tokens[a.role].user.mustChangePassword).toBe(false);
    }
  });

  it('has sample data to explore', async () => {
    const admin = tokens.admin.token;
    expect((await t.call('GET', '/members', { token: admin })).data.members.length).toBe(8);
    const sessions = (await t.call('GET', '/sessions', { token: admin })).data;
    expect((sessions.sessions || sessions).length).toBe(2);
    const mine = await t.call('GET', '/me/attendance', { token: tokens.member.token });
    expect(mine.data.attendance.length).toBe(1);
    const chat = await t.call('GET', '/messenger/conversations/everyone/messages', { token: tokens.member.token });
    expect(chat.data.messages.length).toBeGreaterThanOrEqual(2);
  });

  it('visitors cannot lock others out or touch accounts, cloud sync or backups', async () => {
    const admin = tokens.admin.token;
    const blocked = [
      ['POST', '/auth/change-password', { currentPassword: DEMO_PASSWORD, newPassword: 'Hacked123!' }],
      ['POST', '/users', { username: 'x.y', password: 'Temp1234', role: 'admin' }],
      ['POST', `/users/${tokens.secretary.user.id}/reset-password`, {}],
      ['PUT', '/sync/config', { url: 'libsql://x.turso.io', authToken: 'x' }],
      ['DELETE', '/members', { confirm: true }],
      ['DELETE', '/sessions', { confirm: true }]
    ];
    for (const [method, path, body] of blocked) {
      const r = await t.call(method, path, { token: admin, body });
      expect(r.status, `${method} ${path}`).toBe(403);
      expect(r.data.code).toBe('DEMO_DISABLED');
    }
    for (let i = 0; i < 8; i++) await t.call('POST', '/auth/login', { body: { login: 'visitor.secretary', password: 'wrong' } });
    expect((await t.call('POST', '/auth/login', { body: { login: 'visitor.secretary', password: DEMO_PASSWORD } })).status).toBe(200);
  });

  it('everything else can be tried (e.g. adding a member)', async () => {
    const r = await t.call('POST', '/members', { token: tokens.admin.token, body: { fullName: 'Trial Visitor' } });
    expect(r.status).toBe(201);
  });
});
