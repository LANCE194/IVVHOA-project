import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startTestServer } from './helpers.js';

// Every role against every area of the API. 403 = blocked by role,
// anything else (200/201/400/404) = the role got past the permission check.
let t;
const tok = {};

async function signIn(login, password) {
  const r = await t.call('POST', '/auth/login', { body: { login, password } });
  const c = await t.call('POST', '/auth/change-password', { token: r.data.token, body: { currentPassword: password, newPassword: 'Changed123' } });
  return c.data.token;
}

beforeAll(async () => {
  t = await startTestServer();
  tok.president = (await t.call('POST', '/setup', { body: { fullName: 'Pres', email: 'p@example.com', password: 'Strong123pass' } })).data.token;
  for (const role of ['secretary', 'treasurer']) {
    await t.call('POST', '/users', { token: tok.president, body: { email: `${role}@example.com`, password: 'Temp1234', role } });
    tok[role] = await signIn(`${role}@example.com`, 'Temp1234');
  }
  const m = await t.call('POST', '/members', { token: tok.president, body: { fullName: 'Role Member' } });
  await t.call('POST', '/users', { token: tok.president, body: { username: 'rolemember', password: 'Temp1234', role: 'member', memberId: m.data.member.id } });
  tok.member = await signIn('rolemember', 'Temp1234');
});
afterAll(async () => { await t.close(); });

const P = 'president';
const S = 'secretary';
const T = 'treasurer';
const M = 'member';
const ALL = [P, S, T, M];

// [method, path, body, roles allowed]
const MATRIX = [
  ['GET', '/members', undefined, [P, S, T]],
  ['POST', '/members', { fullName: 'X Y' }, [P]],
  ['DELETE', '/members', { confirm: false }, [P]],
  ['GET', '/sessions', undefined, [P, S, T]],
  ['POST', '/sessions', {}, [P, S]],
  ['POST', '/sessions/nope/open', undefined, [P, S]],
  ['POST', '/sessions/nope/close', undefined, [P, S]],
  ['DELETE', '/sessions/nope', undefined, [P, S]],
  ['GET', '/attendance/session/nope', undefined, [P, S]],
  ['POST', '/attendance/check-in', {}, [P, S]],
  ['GET', '/payments/penalties', undefined, [P, S, T]],
  ['POST', '/payments/penalties', {}, [P, T]],
  ['POST', '/payments/penalties/nope/waive', { reason: 'x' }, [P, T]],
  ['POST', '/payments/penalties/nope/pay', { amount: 1 }, [P, T]],
  ['GET', '/contributions', undefined, [P, S, T]],
  ['POST', '/contributions', {}, [P, T]],
  ['POST', '/contribution-purposes', {}, [P, T]],
  ['GET', '/treasurer-dashboard/summary', undefined, [P, T]],
  ['GET', '/reports/penalties', undefined, [P, S, T]],
  ['GET', '/analytics/yearly?year=2026', undefined, [P, S, T]],
  ['GET', '/archive/files', undefined, [P, S, T]],
  ['DELETE', '/archive/files/nope', undefined, [P, S, T]],
  ['GET', '/audit', undefined, [P, S]],
  ['GET', '/users', undefined, [P]],
  ['POST', '/users', {}, [P]],
  ['PUT', '/settings', { ui_font_size: '14' }, [P, S, T]], // officers: font size only
  ['GET', '/settings', undefined, ALL],
  ['GET', '/sync/status', undefined, [P]],
  ['GET', '/backup/list', undefined, [P]],
  ['POST', '/qr-delivery/member/nope', { channel: 'messenger' }, [P]],
  ['GET', '/notifications/status', undefined, [P]],
  ['GET', '/me/attendance', undefined, [M]],
  ['GET', '/me/qr', undefined, [M]],
  ['GET', '/messenger/conversations', undefined, ALL],
  ['GET', '/messenger/contacts', undefined, ALL]
];

describe('role restrictions (president, secretary, treasurer, member)', () => {
  for (const [method, path, body, allowed] of MATRIX) {
    for (const role of ALL) {
      const expectAllowed = allowed.includes(role);
      it(`${role.padEnd(9)} ${expectAllowed ? 'CAN   ' : 'cannot'} ${method} ${path}`, async () => {
        const r = await t.call(method, path, { token: tok[role], body });
        if (expectAllowed) expect(r.status).not.toBe(403);
        else expect(r.status).toBe(403);
      });
    }
  }

  it('non-admins only receive public settings', async () => {
    for (const role of [S, T, M]) {
      const s = (await t.call('GET', '/settings', { token: tok[role] })).data.settings;
      expect(Object.keys(s).some((k) => k.startsWith('email_') && k !== 'email_enabled')).toBe(false);
    }
  });

  it('secretary and treasurer can only change their font size', async () => {
    const before = (await t.call('GET', '/settings', { token: tok[P] })).data.settings.penalty_late_amount;
    for (const role of [S, T]) {
      await t.call('PUT', '/settings', { token: tok[role], body: { penalty_late_amount: '999', ui_font_size: '15' } });
    }
    const after = (await t.call('GET', '/settings', { token: tok[P] })).data.settings;
    expect(after.penalty_late_amount).toBe(before);
    expect(String(after.ui_font_size)).toBe('15');
  });

  it('a member can only read their own penalties', async () => {
    const r = await t.call('GET', '/payments/penalties/member/someone-else', { token: tok.member });
    expect(r.status).toBe(403);
  });
});
