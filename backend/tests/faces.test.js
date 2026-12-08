import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startTestServer } from './helpers.js';
import { distance } from '../services/faceService.js';

// Face descriptors are 128 numbers. Synthetic ones stand in for real faces:
// samples of one "person" are a base vector plus small noise (distance ~0.3),
// different people are independent vectors (distance ~1.4) — the same
// separation the face-recognition network produces for real photos.
let seed = 42;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
const person = () => Array.from({ length: 128 }, () => rand() * 0.3);
const sample = (base, noise = 0.05) => base.map((x) => x + rand() * noise);
const samples = (base, n = 4) => Array.from({ length: n }, () => sample(base));

let t;
let admin;
let secretary;
let treasurer;
let sessionId;
const people = {};
const members = {};

async function signIn(login, password) {
  const r = await t.call('POST', '/auth/login', { body: { login, password } });
  const c = await t.call('POST', '/auth/change-password', { token: r.data.token, body: { currentPassword: password, newPassword: 'Changed123' } });
  return c.data.token;
}

beforeAll(async () => {
  t = await startTestServer();
  admin = (await t.call('POST', '/setup', { body: { fullName: 'Pres', email: 'pres@face.test', password: 'Strong123pass' } })).data.token;
  await t.call('POST', '/users', { token: admin, body: { email: 'sec@face.test', password: 'Temp1234', role: 'secretary' } });
  await t.call('POST', '/users', { token: admin, body: { email: 'tre@face.test', password: 'Temp1234', role: 'treasurer' } });
  secretary = await signIn('sec@face.test', 'Temp1234');
  treasurer = await signIn('tre@face.test', 'Temp1234');
  for (const name of ['maria', 'juan', 'pedro', 'stranger', 'ana']) people[name] = person();
  for (const [key, fullName, proxyName] of [['maria', 'Maria Santos', 'Juan Santos'], ['pedro', 'Pedro Reyes', null], ['ana', 'Ana Cruz', null]]) {
    const m = (await t.call('POST', '/members', { token: admin, body: { fullName, proxyName } })).data.member;
    const qr = (await t.call('GET', `/qrcodes/member/${m.id}`, { token: admin })).data.qrCode.code_value;
    members[key] = { ...m, qr };
  }
  const s = await t.call('POST', '/sessions', { token: admin, body: { name: 'Face Test Assembly', scheduledStart: '2099-01-31T09:00', timeInStart: '00:00', timeInEnd: '23:59' } });
  sessionId = s.data.session.id;
  await t.call('POST', `/sessions/${sessionId}/open`, { token: admin });
});
afterAll(async () => { await t.close(); });

const checkIn = (token, key, face) => t.call('POST', '/attendance/check-in', { token, body: { sessionId, qrValue: members[key].qr, face } });

describe('face recognition at check-in', () => {
  it('synthetic faces behave like real ones', () => {
    expect(distance(sample(people.maria), sample(people.maria))).toBeLessThan(0.45);
    expect(distance(people.maria, people.juan)).toBeGreaterThan(0.9);
  });

  it('only the president and secretary can see or enrol faces', async () => {
    expect((await t.call('GET', `/faces/member/${members.maria.id}`, { token: treasurer })).status).toBe(403);
    expect((await t.call('GET', `/faces/member/${members.maria.id}`, { token: secretary })).status).toBe(200);
  });

  it('is required by default: an un-enrolled member cannot check in by QR alone', async () => {
    const r = await checkIn(secretary, 'maria');
    expect(r.status).toBe(409);
    expect(r.data.code).toBe('FACE_NOT_ENROLLED');
    expect(r.data.member.proxyName).toBe('Juan Santos');
  });

  it('enrols the member and the proxy', async () => {
    const m = await t.call('PUT', `/faces/member/${members.maria.id}/member`, { token: secretary, body: { descriptors: samples(people.maria), photo: 'data:image/jpeg;base64,AAAA' } });
    expect(m.status).toBe(200);
    expect(m.data.profile).toMatchObject({ person: 'member', name: 'Maria Santos', samples: 4 });
    expect(m.data.profile.descriptors).toBeUndefined(); // never sent back
    const p = await t.call('PUT', `/faces/member/${members.maria.id}/proxy`, { token: secretary, body: { descriptors: samples(people.juan) } });
    expect(p.status).toBe(200);
    expect(p.data.profile.name).toBe('Juan Santos');
    const list = await t.call('GET', `/faces/member/${members.maria.id}`, { token: admin });
    expect(list.data.profiles.map((x) => x.person)).toEqual(['member', 'proxy']);
  });

  it('refuses inconsistent samples and too few samples', async () => {
    expect((await t.call('PUT', `/faces/member/${members.pedro.id}/member`, { token: secretary, body: { descriptors: [people.pedro, people.stranger, people.ana] } })).status).toBe(400);
    expect((await t.call('PUT', `/faces/member/${members.pedro.id}/member`, { token: secretary, body: { descriptors: [people.pedro] } })).status).toBe(400);
  });

  it('one person cannot be enrolled for two members (or as their own proxy)', async () => {
    const dup = await t.call('PUT', `/faces/member/${members.pedro.id}/member`, { token: secretary, body: { descriptors: samples(people.maria) } });
    expect(dup.status).toBe(409);
    expect(dup.data.code).toBe('FACE_DUPLICATE');
    const selfProxy = await t.call('PUT', `/faces/member/${members.pedro.id}/proxy`, { token: secretary, body: { name: 'Fake Proxy', descriptors: samples(people.juan) } });
    expect(selfProxy.status).toBe(409);
  });

  it('asks for the face after the QR scan', async () => {
    const r = await checkIn(secretary, 'maria');
    expect(r.status).toBe(428);
    expect(r.data.code).toBe('FACE_REQUIRED');
    expect(r.data.profiles.map((p) => p.name)).toEqual(['Maria Santos', 'Juan Santos']);
  });

  it('rejects a substitute with someone else\'s QR (and logs it)', async () => {
    const r = await checkIn(secretary, 'maria', { descriptor: sample(people.stranger), liveness: true });
    expect(r.status).toBe(403);
    expect(r.data.code).toBe('FACE_MISMATCH');
    const live = await t.call('GET', `/attendance/session/${sessionId}`, { token: admin });
    expect(live.data.attendance).toHaveLength(0);
    const audit = await t.call('GET', '/audit?limit=20', { token: admin });
    expect(JSON.stringify(audit.data)).toContain('attendance_face_mismatch');
  });

  it('accepts the proxy and records who attended', async () => {
    const r = await checkIn(secretary, 'maria', { descriptor: sample(people.juan), liveness: true });
    expect(r.status).toBe(200);
    expect(r.data.attendee).toEqual({ type: 'proxy', name: 'Juan Santos', verifiedBy: 'face' });
    const row = (await t.call('GET', `/attendance/session/${sessionId}`, { token: admin })).data.attendance[0];
    expect(row).toMatchObject({ attendee_type: 'proxy', attendee_name: 'Juan Santos', verified_by: 'face' });
    expect(row.face_distance).toBeLessThan(0.5);
  });

  it('rejects a look-alike being enrolled as a different member', async () => {
    // Ana looks a lot like Maria (distance under the threshold) but is enrolled as herself.
    const lookalike = people.maria.map((x, i) => x + (i % 2 ? 0.032 : -0.032)); // ~0.36 from Maria
    expect(distance(lookalike, people.maria)).toBeLessThan(0.45);
    const enrol = await t.call('PUT', `/faces/member/${members.ana.id}/member`, { token: admin, body: { descriptors: samples(lookalike) } });
    expect(enrol.status).toBe(409); // too close to Maria to enrol as a different person
  });

  it('accepts the member themself', async () => {
    await t.call('PUT', `/faces/member/${members.pedro.id}/member`, { token: secretary, body: { descriptors: samples(people.pedro) } });
    const r = await checkIn(secretary, 'pedro', { descriptor: sample(people.pedro) });
    expect(r.status).toBe(200);
    expect(r.data.attendee.type).toBe('member');
  });

  it('only the president can record without a face match, with a reason', async () => {
    expect((await checkIn(secretary, 'ana', { override: true, reason: 'camera broken' })).status).toBe(403);
    expect((await checkIn(admin, 'ana', { override: true })).status).toBe(400);
    const ok = await checkIn(admin, 'ana', { override: true, reason: 'Camera broken, identity checked by ID card' });
    expect(ok.status).toBe(200);
    expect(ok.data.attendee.verifiedBy).toBe('override');
  });

  it('offline scans are face-checked when they are uploaded', async () => {
    const s2 = await t.call('POST', '/sessions', { token: admin, body: { name: 'Second', scheduledStart: '2099-02-28T09:00', timeInStart: '00:00', timeInEnd: '23:59' } });
    await t.call('POST', `/sessions/${s2.data.session.id}/open`, { token: admin });
    const at = new Date().toISOString();
    const r = await t.call('POST', '/backup/sync', { token: secretary, body: { scans: [
      { sessionId: s2.data.session.id, qrValue: members.maria.qr, type: 'check-in', clientTimestamp: at },
      { sessionId: s2.data.session.id, qrValue: members.pedro.qr, type: 'check-in', clientTimestamp: at, face: { descriptor: sample(people.pedro) } }
    ] } });
    expect(r.data.results.map((x) => x.ok)).toEqual([false, true]);
  });

  it('optional mode lets un-enrolled members in by QR; off mode skips faces', async () => {
    const s3 = await t.call('POST', '/sessions', { token: admin, body: { name: 'Third', scheduledStart: '2099-03-31T09:00', timeInStart: '00:00', timeInEnd: '23:59' } });
    sessionId = s3.data.session.id;
    await t.call('POST', `/sessions/${sessionId}/open`, { token: admin });
    expect((await t.call('PUT', '/settings', { token: admin, body: { face_verification: 'maybe' } })).status).toBe(400);
    await t.call('PUT', '/settings', { token: admin, body: { face_verification: 'optional' } });
    const ana = await checkIn(secretary, 'ana');
    expect(ana.status).toBe(200);
    expect(ana.data.attendee.verifiedBy).toBe('qr');
    expect((await checkIn(secretary, 'maria', { descriptor: sample(people.stranger) })).status).toBe(403); // enrolled: still checked
    await t.call('PUT', '/settings', { token: admin, body: { face_verification: 'off' } });
    expect((await checkIn(secretary, 'maria')).status).toBe(200);
  });

  it('removing a face', async () => {
    expect((await t.call('DELETE', `/faces/member/${members.maria.id}/proxy`, { token: secretary })).status).toBe(200);
    expect((await t.call('GET', `/faces/member/${members.maria.id}`, { token: admin })).data.profiles).toHaveLength(1);
  });
});
