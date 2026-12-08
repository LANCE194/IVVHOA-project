import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { db } from '../database/db.js';
import { startTestServer } from './helpers.js';

let t;
let adminToken;

beforeAll(async () => { t = await startTestServer(); });
afterAll(async () => { await t.close(); });

describe('first-run setup (no fake default accounts)', () => {
  it('reports that setup is needed on an empty database', async () => {
    const { data } = await t.call('GET', '/setup/status');
    expect(data).toEqual({ needsSetup: true, waitingForSync: false, portalNotReady: false });
    expect(db.prepare('SELECT COUNT(*) c FROM users').get().c).toBe(0);
  });

  it('rejects weak passwords', async () => {
    const r = await t.call('POST', '/setup', { body: { fullName: 'Ana Cruz', email: 'ana@example.com', password: 'short' } });
    expect(r.status).toBe(400);
  });

  it('creates the first real admin and returns a session', async () => {
    const r = await t.call('POST', '/setup', { body: { fullName: 'Ana Cruz', email: 'Ana@Example.com', password: 'Strong123pass' } });
    expect(r.status).toBe(201);
    expect(r.data.user).toMatchObject({ email: 'ana@example.com', role: 'admin', fullName: 'Ana Cruz', mustChangePassword: false });
    adminToken = r.data.token;
  });

  it('cannot be run twice', async () => {
    const r = await t.call('POST', '/setup', { body: { fullName: 'Eve', email: 'eve@example.com', password: 'Strong123pass' } });
    expect(r.status).toBe(409);
    expect((await t.call('GET', '/setup/status')).data.needsSetup).toBe(false);
  });
});

describe('auth', () => {
  it('logs in case-insensitively and rejects bad input types', async () => {
    expect((await t.call('POST', '/auth/login', { body: { email: 'ANA@example.com', password: 'Strong123pass' } })).status).toBe(200);
    expect((await t.call('POST', '/auth/login', { body: { email: ['x'], password: 1 } })).status).toBe(400);
    expect((await t.call('POST', '/auth/login', { body: { email: 'ana@example.com', password: 'nope' } })).status).toBe(401);
    // Spaces picked up when copying the email or password are ignored.
    expect((await t.call('POST', '/auth/login', { body: { login: '  ana@example.com ', password: ' Strong123pass ' } })).status).toBe(200);
    expect((await t.call('POST', '/auth/login', { body: { login: 'ana@example.com', password: 'Strong123pas' } })).status).toBe(401);
  });

  it('rejects requests without a valid token', async () => {
    expect((await t.call('GET', '/members')).status).toBe(401);
    expect((await t.call('GET', '/members', { token: 'garbage' })).status).toBe(401);
  });
});

describe('user management + forced password change', () => {
  let memberId;
  let secretaryId;

  it('creates a member record (with QR code)', async () => {
    const r = await t.call('POST', '/members', { token: adminToken, body: { fullName: 'Juan Dela Cruz', address: 'Blk 1 Lot 2', phone: '09171234567' } });
    expect(r.status).toBe(201);
    expect(r.data.qrCode.codeValue).toContain(r.data.member.id);
    memberId = r.data.member.id;
  });

  it('creates officer and member-portal logins', async () => {
    const sec = await t.call('POST', '/users', { token: adminToken, body: { email: 'sec@example.com', password: 'Temp1234', role: 'secretary', fullName: 'Sec Retary' } });
    expect(sec.status).toBe(201);
    expect(sec.data.user.must_change_password).toBe(1);
    secretaryId = sec.data.user.id;

    const missingLink = await t.call('POST', '/users', { token: adminToken, body: { email: 'm@example.com', password: 'Temp1234', role: 'member' } });
    expect(missingLink.status).toBe(400);

    const mem = await t.call('POST', '/users', { token: adminToken, body: { email: 'juan@example.com', password: 'Temp1234', role: 'member', memberId } });
    expect(mem.status).toBe(201);
    expect(mem.data.user.member_name).toBe('Juan Dela Cruz');

    const dup = await t.call('POST', '/users', { token: adminToken, body: { email: 'juan2@example.com', password: 'Temp1234', role: 'member', memberId } });
    expect(dup.status).toBe(400);
  });

  it('blocks a temporary-password account until it changes its password', async () => {
    const login = await t.call('POST', '/auth/login', { body: { email: 'sec@example.com', password: 'Temp1234' } });
    expect(login.data.user.mustChangePassword).toBe(true);
    const blocked = await t.call('GET', '/sessions', { token: login.data.token });
    expect(blocked.status).toBe(403);
    expect(blocked.data.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const changed = await t.call('POST', '/auth/change-password', { token: login.data.token, body: { currentPassword: 'Temp1234', newPassword: 'MyOwnPass99' } });
    expect(changed.status).toBe(200);
    expect((await t.call('GET', '/sessions', { token: changed.data.token })).status).toBe(200);
  });

  it('deactivation takes effect immediately', async () => {
    const login = await t.call('POST', '/auth/login', { body: { email: 'sec@example.com', password: 'MyOwnPass99' } });
    await t.call('PUT', `/users/${secretaryId}`, { token: adminToken, body: { isActive: false } });
    expect((await t.call('GET', '/sessions', { token: login.data.token })).status).toBe(401);
  });

  it('protects the last admin', async () => {
    const me = await t.call('GET', '/auth/me', { token: adminToken });
    const r = await t.call('PUT', `/users/${me.data.user.id}`, { token: adminToken, body: { role: 'secretary' } });
    expect(r.status).toBe(400);
  });

  it('hides integration secrets from non-admins', async () => {
    await t.call('PUT', '/settings', { token: adminToken, body: { email_pass: 'smtp-secret', ui_font_size: '16' } });
    const memberLogin = await t.call('POST', '/auth/login', { body: { email: 'juan@example.com', password: 'Temp1234' } });
    const changed = await t.call('POST', '/auth/change-password', { token: memberLogin.data.token, body: { currentPassword: 'Temp1234', newPassword: 'JuanPass123' } });
    const s = await t.call('GET', '/settings', { token: changed.data.token });
    expect(s.data.settings.ui_font_size).toBe('16');
    expect(s.data.settings.email_pass).toBeUndefined();
    expect((await t.call('GET', '/settings', { token: adminToken })).data.settings.email_pass).toBe('smtp-secret');
  });
});

describe('attendance → penalties → payments', () => {
  let sessionId;
  let qrValue;
  let absentMemberId;

  it('runs a session end to end', async () => {
    // QR-only flow here; face recognition has its own tests (faces.test.js).
    await t.call('PUT', '/settings', { token: adminToken, body: { face_verification: 'off' } });
    const members = (await t.call('GET', '/members', { token: adminToken })).data.members;
    const juan = members.find((m) => m.full_name === 'Juan Dela Cruz');
    qrValue = (await t.call('GET', `/qrcodes/member/${juan.id}`, { token: adminToken })).data.qrCode.code_value;
    absentMemberId = (await t.call('POST', '/members', { token: adminToken, body: { fullName: 'Maria Santos' } })).data.member.id;

    const s = await t.call('POST', '/sessions', {
      token: adminToken,
      body: { name: 'General Assembly', scheduledStart: '2099-01-31T09:00', timeInStart: '08:00', timeInEnd: '09:15', absentPenaltyAmount: 200 }
    });
    expect(s.status).toBe(201);
    sessionId = s.data.session.id;

    expect((await t.call('POST', '/attendance/check-in', { token: adminToken, body: { sessionId, qrValue } })).status).toBe(400); // not open yet
    await t.call('POST', `/sessions/${sessionId}/open`, { token: adminToken });
    const scan = await t.call('POST', '/attendance/check-in', { token: adminToken, body: { sessionId, qrValue: ` ${qrValue} ` } });
    expect(scan.status).toBe(200);
    expect(scan.data.status).toBe('present');

    const close = await t.call('POST', `/sessions/${sessionId}/close`, { token: adminToken });
    expect(close.data.absenteesCharged).toBe(1);
  });

  it('validates and records payments', async () => {
    const { penalties } = (await t.call('GET', '/payments/penalties', { token: adminToken })).data;
    const p = penalties.find((x) => x.member_id === absentMemberId);
    expect(p.amount).toBe(200);
    const pay = (body) => t.call('POST', `/payments/penalties/${p.id}/pay`, { token: adminToken, body });
    expect((await pay({ amount: -5, method: 'cash' })).status).toBe(400);
    expect((await pay({ amount: 500, method: 'cash' })).status).toBe(400);
    const part = await pay({ amount: '50', method: 'gcash' });
    expect(part.status).toBe(200);
    expect(part.data.penalty).toMatchObject({ status: 'partial', amount_paid: 50 });
    const rest = await pay({ amount: 150, method: 'cash' });
    expect(rest.data.penalty).toMatchObject({ status: 'paid', amount_paid: 200 });

    // Voiding a payment puts the balance back.
    const { payments } = (await t.call('GET', `/payments/penalties/payments?ids=${p.id}`, { token: adminToken })).data;
    expect(payments).toHaveLength(2);
    const voided = await t.call('DELETE', `/payments/penalties/payments/${payments[0].id}`, { token: adminToken });
    expect(voided.data.penalty).toMatchObject({ status: 'partial', amount_paid: 150 });
  });

  it('includes sessions held on the 31st in monthly analytics', async () => {
    const r = await t.call('GET', '/analytics/monthly?year=2099&month=1', { token: adminToken });
    expect(r.data.sessions.map((x) => x.session.name)).toContain('General Assembly');
  });

  it('deletes a session with all dependent rows', async () => {
    expect((await t.call('DELETE', `/sessions/${sessionId}`, { token: adminToken })).status).toBe(200);
    expect(db.prepare('SELECT COUNT(*) c FROM attendance WHERE session_id = ?').get(sessionId).c).toBe(0);
    expect(db.pragma('foreign_key_check')).toEqual([]);
  });
});

describe('temporary data', () => {
  it('stores per-user drafts that expire and never sync', async () => {
    const put = await t.call('PUT', '/temp/drafts/new-session', { token: adminToken, body: { value: { name: 'Draft' } } });
    expect(put.status).toBe(200);
    expect((await t.call('GET', '/temp/drafts/new-session', { token: adminToken })).data.draft.value).toEqual({ name: 'Draft' });

    db.prepare("UPDATE temp_store SET expires_at = '2000-01-01T00:00:00Z'").run();
    expect((await t.call('GET', '/temp/drafts/new-session', { token: adminToken })).data.draft).toBeNull();
    expect(db.prepare("SELECT COUNT(*) c FROM sqlite_master WHERE type='trigger' AND tbl_name='temp_store'").get().c).toBe(0);
  });
});
