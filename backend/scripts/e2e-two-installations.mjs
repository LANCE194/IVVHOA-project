// End-to-end "virtual run": starts TWO real servers exactly as they run in
// production and checks they work together through cloud sync.
//
//   desktop  = officers' Electron backend (APP_MODE=desktop, PORTAL=officers)
//   website  = member website              (PORTAL=members, NODE_ENV=production)
//   hub      = a local libSQL file standing in for Turso (same client + SQL)
//
// Usage:  node scripts/e2e-two-installations.mjs
// Pass a real Turso database to test the cloud itself (use an EMPTY test DB):
//   TURSO_TEST_URL=libsql://… TURSO_TEST_TOKEN=… node scripts/e2e-two-installations.mjs
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import net from 'net';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(here, '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ivvhoa-e2e-'));
const hubUrl = process.env.TURSO_TEST_URL || `file:${path.join(work, 'hub.db').split(path.sep).join('/')}`;
const hubToken = process.env.TURSO_TEST_TOKEN || '';

const results = [];
const procs = [];
let failures = 0;

function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`${ok ? '  ✔' : '  ✘'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const freePort = () => new Promise((resolve) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startServer(name, extraEnv) {
  const port = await freePort();
  const dir = path.join(work, name);
  fs.mkdirSync(dir, { recursive: true });
  const env = {
    ...process.env,
    PORT: String(port),
    HOST: '127.0.0.1',
    DB_PATH: path.join(dir, 'ivgva.db'),
    STORAGE_DIR: path.join(dir, 'storage'),
    JWT_SECRET: `e2e-${name}-secret-${'x'.repeat(40)}`,
    TURSO_DATABASE_URL: hubUrl,
    TURSO_AUTH_TOKEN: hubToken,
    SYNC_INTERVAL_SECONDS: '5',
    SYNC_STARTUP_WAIT_MS: '8000',
    AUTO_BACKUP_HOURS: '0',
    // Test passwords for the default officer accounts (the real ones are only
    // stored as hashes in services/defaultAccounts.js).
    DEFAULT_OFFICER_PASSWORD_PRESIDENT: 'E2e-President-2026',
    DEFAULT_OFFICER_PASSWORD_SECRETARY: 'E2e-Secretary-2026',
    DEFAULT_OFFICER_PASSWORD_TREASURER: 'E2e-Treasurer-2026',
    ...extraEnv
  };
  const child = spawn(process.execPath, ['--no-warnings', 'server.js'], { cwd: backendRoot, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const log = fs.createWriteStream(path.join(work, `${name}.log`));
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  procs.push(child);
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.ok) return { name, base, port, child, health: await r.json() };
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error(`${name} did not start (see ${path.join(work, `${name}.log`)})`);
}

function client(server) {
  return async function call(method, p, { token, body, form } = {}) {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(`${server.base}/api${p}`, { method, headers, body: payload });
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json().catch(() => ({})) : Buffer.from(await res.arrayBuffer());
    return { status: res.status, data, headers: res.headers };
  };
}

// Waits until fn() returns truthy (pulling through the hub takes a few seconds).
async function eventually(fn, timeoutMs = 30000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeoutMs) {
    last = await fn();
    if (last) return { value: last, ms: Date.now() - start };
    await sleep(500);
  }
  return { value: null, ms: Date.now() - start };
}

async function signIn(call, login, password, newPassword = 'Changed123') {
  const r = await call('POST', '/auth/login', { body: { login, password } });
  if (r.status !== 200) return { status: r.status, error: r.data.error };
  if (!r.data.user.mustChangePassword) return { token: r.data.token, user: r.data.user };
  const c = await call('POST', '/auth/change-password', { token: r.data.token, body: { currentPassword: password, newPassword } });
  return { token: c.data.token, user: c.data.user };
}

async function main() {
  console.log(`Hub: ${hubUrl.startsWith('file:') ? 'local libSQL stand-in for Turso' : 'REAL Turso database'}`);
  console.log(`Work folder: ${work}\n`);

  // ── 1. Desktop (officers) ─────────────────────────────────────────────────
  console.log('1. Officers\' desktop app');
  const desktop = await startServer('desktop', { APP_MODE: 'desktop', PORTAL: 'officers', NODE_ENV: 'production' });
  const D = client(desktop);
  check('desktop backend starts with cloud sync', desktop.health.portal === 'officers');

  const page = await fetch(`${desktop.base}/`);
  const html = await page.text();
  check('serves the web app (index.html)', page.ok && html.includes('<div id="root">'));
  check('Content-Security-Policy header present', (page.headers.get('content-security-policy') || '').includes("script-src 'self'"));
  check('API responses are not cacheable', (await fetch(`${desktop.base}/api/health`)).headers.get('cache-control') === 'no-store');

  const setupNeeded = await D('GET', '/setup/status');
  check('new desktop needs no setup: default officer accounts exist', setupNeeded.data.needsSetup === false);
  const defaults = [['president', 'admin@ivgva.local', 'E2e-President-2026'], ['secretary', 'secretary@ivgva.local', 'E2e-Secretary-2026'], ['treasurer', 'treasurer@ivgva.local', 'E2e-Treasurer-2026']];
  const officers = {};
  for (const [role, login, password] of defaults) {
    const r = await D('POST', '/auth/login', { body: { login, password } });
    officers[role] = { token: r.data.token, user: r.data.user };
    check(`${role} signs in with the default ${login} (permanent password, no forced change)`, r.status === 200 && r.data.user && !r.data.user.mustChangePassword, r.data.error || '');
  }
  const pres = officers.president.token;

  const m1 = await D('POST', '/members', { token: pres, body: { fullName: 'Maria Santos', address: 'Phase 1 Blk 2 Lot 3' } });
  const m2 = await D('POST', '/members', { token: pres, body: { fullName: 'Pedro Reyes', address: 'Phase 2 Blk 7 Lot 1' } });
  const logins = await D('POST', '/users/member-logins', { token: pres, body: { memberIds: [m1.data.member.id, m2.data.member.id] } });
  const slip = (id) => (logins.data.created || logins.data.logins || []).find((l) => l.memberId === id || l.member_id === id);
  const maria = slip(m1.data.member.id);
  check('member logins created on desktop', !!maria?.username && !!maria?.password, maria ? maria.username : JSON.stringify(logins.data).slice(0, 120));

  const memberOnDesktop = await D('POST', '/auth/login', { body: { login: maria.username, password: maria.password } });
  check('desktop refuses member logins (officers only)', memberOnDesktop.status === 403);

  await D('POST', '/sync/now', { token: pres });

  // ── 2. Website (members) ──────────────────────────────────────────────────
  console.log('\n2. Member website (fresh server, downloads data from the cloud)');
  const website = await startServer('website', { PORTAL: 'members', NODE_ENV: 'production' });
  const W = client(website);
  check('website backend starts with cloud sync', website.health.portal === 'members');
  const setupStatus = await W('GET', '/setup/status');
  check('website never offers first-run setup', setupStatus.data.needsSetup === false, JSON.stringify(setupStatus.data));

  const officerOnWeb = await W('POST', '/auth/login', { body: { login: 'president', password: 'E2e-President-2026' } });
  check('website refuses officer logins (members only)', officerOnWeb.status === 403);

  const mariaWeb = await eventually(async () => {
    const r = await signIn(W, maria.username, maria.password, 'MariaPass2026');
    return r.token ? r : null;
  });
  check('member signs in on the website with the slip from the desktop', !!mariaWeb.value, `${mariaWeb.ms} ms`);
  const mariaTok = mariaWeb.value.token;
  const mariaId = mariaWeb.value.user.id;

  // ── 3. Messenger across the two installations ─────────────────────────────
  console.log('\n3. Messenger: desktop ⇄ website');
  const dm = await D('POST', '/messenger/conversations', { token: pres, body: { type: 'direct', userId: mariaId } });
  check('president opens a chat with Maria on desktop', dm.status === 200);
  const convId = dm.data.conversation.id;

  const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(700 * 1024, 65)]); // ~700 KB, 3 chunks
  const form = new FormData();
  form.append('body', 'Good morning Maria! Attached is the assembly agenda.');
  form.append('files', new Blob([pdf], { type: 'application/pdf' }), 'Agenda.pdf');
  const sent = await D('POST', `/messenger/conversations/${convId}/messages`, { token: pres, form });
  check('desktop sends a message with a PDF', sent.status === 201);
  const fileId = sent.data.message.files[0].id;

  const arrived = await eventually(async () => {
    const r = await W('GET', `/messenger/conversations/${convId}/messages`, { token: mariaTok });
    return r.status === 200 && r.data.messages.find((m) => m.id === sent.data.message.id) ? r : null;
  });
  check('message reaches the member website', !!arrived.value, `${arrived.ms} ms`);
  const unreadWeb = await W('GET', '/messenger/unread', { token: mariaTok });
  check('member sees it as unread', unreadWeb.data.unread >= 1, `unread=${unreadWeb.data.unread}`);

  const file = await eventually(async () => {
    const r = await W('GET', `/messenger/files/${fileId}?download=1`, { token: mariaTok });
    return r.status === 200 ? r : null;
  });
  check('attachment downloads on the website byte-for-byte', !!file.value && Buffer.compare(file.value.data, pdf) === 0, `${file.ms} ms`);

  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
  const reply = new FormData();
  reply.append('body', 'Thank you po! Here is my receipt.');
  reply.append('replyToId', sent.data.message.id);
  reply.append('files', new Blob([png], { type: 'image/png' }), 'receipt.png');
  const replied = await W('POST', `/messenger/conversations/${convId}/messages`, { token: mariaTok, form: reply });
  check('member replies with a photo on the website', replied.status === 201);
  const back = await eventually(async () => {
    const r = await D('GET', `/messenger/conversations/${convId}/messages`, { token: pres });
    return r.data.messages?.find((m) => m.id === replied.data.message.id) ? r : null;
  });
  check('reply (with photo) reaches the desktop', !!back.value, `${back.ms} ms`);

  await W('POST', `/messenger/conversations/${convId}/read`, { token: mariaTok });
  const seen = await eventually(async () => {
    const r = await D('GET', `/messenger/conversations/${convId}`, { token: pres });
    const p = r.data.conversation?.participants?.find((x) => x.id === mariaId);
    return p?.lastReadAt && p.lastReadAt >= sent.data.message.createdAt ? p : null;
  });
  check('read receipt ("Seen") syncs back to desktop', !!seen.value, `${seen.ms} ms`);

  await D('POST', `/messenger/messages/${sent.data.message.id}/pin`, { token: pres });
  const pinned = await eventually(async () => {
    const r = await W('GET', `/messenger/conversations/${convId}/pinned`, { token: mariaTok });
    return r.data.messages?.length ? r : null;
  });
  check('pin on desktop shows on website', !!pinned.value, `${pinned.ms} ms`);

  await W('POST', `/messenger/messages/${replied.data.message.id}/react`, { token: mariaTok, body: { emoji: '🙏' } });
  await D('POST', `/messenger/messages/${replied.data.message.id}/react`, { token: pres, body: { emoji: '👍' } });

  const unsent = await W('POST', `/messenger/messages/${replied.data.message.id}/unsend`, { token: mariaTok });
  check('member unsends on website', unsent.data.message?.unsent === true);
  const gone = await eventually(async () => {
    const r = await D('GET', `/messenger/conversations/${convId}/messages`, { token: pres });
    const m = r.data.messages?.find((x) => x.id === replied.data.message.id);
    return m?.unsent && !m.files.length ? m : null;
  });
  check('unsend (and its photo) disappears on desktop too', !!gone.value, `${gone.ms} ms`);

  const announce = new FormData();
  announce.append('body', 'Reminder: General Assembly this Sunday, 9 AM at the clubhouse.');
  const ann = await D('POST', '/messenger/conversations/everyone/messages', { token: officers.secretary.token, form: announce });
  check('secretary posts in "IVVHOA Everyone"', ann.status === 201);
  const annWeb = await eventually(async () => {
    const r = await W('GET', '/messenger/conversations/everyone/messages', { token: mariaTok });
    return r.data.messages?.find((m) => m.id === ann.data.message.id) ? r : null;
  });
  check('announcement reaches members on the website', !!annWeb.value, `${annWeb.ms} ms`);

  const qr = await D('POST', `/qr-delivery/member/${m1.data.member.id}`, { token: pres, body: { channel: 'messenger' } });
  check('QR pass sent via Messenger (replaces SMS)', qr.status === 200);

  // ── 4. Attendance written on desktop appears for the member ───────────────
  console.log('\n4. Attendance: desktop scan → member website');
  const today = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const s = await D('POST', '/sessions', { token: pres, body: { name: 'E2E General Assembly', scheduledStart: `${ymd}T00:05`, timeInStart: '00:00', timeInEnd: '23:58' } });
  check('president creates an event', s.status === 201, s.data.error || '');
  const openR = await D('POST', `/sessions/${s.data.session.id}/open`, { token: officers.secretary.token });
  check('secretary opens the event', openR.status === 200, openR.data.error || '');
  const qrValue = (await D('GET', `/qrcodes/member/${m1.data.member.id}`, { token: pres })).data.qrCode.code_value;
  const qrOnly = await D('POST', '/attendance/check-in', { token: officers.secretary.token, body: { sessionId: s.data.session.id, qrValue } });
  check("QR alone is not enough: Maria's face must be enrolled", qrOnly.status === 409 && qrOnly.data.code === 'FACE_NOT_ENROLLED', qrOnly.data.error);
  // Synthetic face descriptors (128 numbers) stand in for camera captures.
  const face = (seed) => Array.from({ length: 128 }, (_, i) => Math.sin(seed * 997 + i * 13.37) * 0.15);
  const jitter = (d, k) => d.map((x, i) => x + Math.sin(k * 31 + i) * 0.01);
  const enrol = await D('PUT', `/faces/member/${m1.data.member.id}/member`, { token: officers.secretary.token, body: { descriptors: [1, 2, 3, 4].map((k) => jitter(face(1), k)) } });
  check("secretary enrols Maria's face", enrol.status === 200, enrol.data.error || '');
  const imposter = await D('POST', '/attendance/check-in', { token: officers.secretary.token, body: { sessionId: s.data.session.id, qrValue, face: { descriptor: face(2) } } });
  check("someone else with Maria's QR is rejected", imposter.status === 403 && imposter.data.code === 'FACE_MISMATCH');
  const scan = await D('POST', '/attendance/check-in', { token: officers.secretary.token, body: { sessionId: s.data.session.id, qrValue, face: { descriptor: jitter(face(1), 9), liveness: true } } });
  check("secretary scans Maria's QR and her face matches", scan.status === 200 && scan.data.attendee?.verifiedBy === 'face', scan.data.error || scan.data.status);
  const att = await eventually(async () => {
    const r = await W('GET', '/me/attendance', { token: mariaTok });
    return r.data.attendance?.find((a) => a.session_id === s.data.session.id) ? r : null;
  });
  check('Maria sees her attendance on the website', !!att.value, `${att.ms} ms`);

  // ── 5. Restrictions on the live servers ───────────────────────────────────
  console.log('\n5. Restrictions');
  check('treasurer cannot close events', (await D('POST', `/sessions/${s.data.session.id}/close`, { token: officers.treasurer.token })).status === 403);
  check('secretary cannot record payments', (await D('POST', '/payments/penalties/nope/pay', { token: officers.secretary.token, body: { amount: 1 } })).status === 403);
  check('member cannot list members', (await W('GET', '/members', { token: mariaTok })).status === 403);
  check('member cannot read someone else\'s chat file', (await W('GET', `/messenger/files/${fileId}`, { token: (await signIn(W, slip(m2.data.member.id).username, slip(m2.data.member.id).password, 'PedroPass2026')).token })).status === 404);
  check('forged token rejected', (await W('GET', '/me/attendance', { token: 'eyJhbGciOiJIUzI1NiJ9.e30.forged' })).status === 401);

  // ── 6. Crash safety ───────────────────────────────────────────────────────
  console.log('\n6. Crash safety (hard kills, like a crash or power cut)');
  const lastWords = new FormData();
  lastWords.append('body', 'Sent one moment before the website crashed.');
  const t0 = Date.now();
  const lw = await W('POST', `/messenger/conversations/${convId}/messages`, { token: mariaTok, form: lastWords });
  check('website answers "sent" only after the message is in the cloud', lw.status === 201, `${Date.now() - t0} ms`);
  website.child.kill('SIGKILL');
  const website2 = await startServer('website-after-crash', { PORTAL: 'members', NODE_ENV: 'production' });
  const W2 = client(website2);
  const maria2 = await signIn(W2, maria.username, 'MariaPass2026');
  check('member\'s new password survived the website crash (fresh empty server)', !!maria2.token);
  const kept = await W2('GET', `/messenger/conversations/${convId}/messages`, { token: maria2.token });
  check('message sent just before the crash is still there', !!kept.data.messages?.find((m) => m.id === lw.data.message.id));

  const pc = new FormData();
  pc.append('body', 'Saved on the desktop just before a power cut.');
  const pcMsg = await D('POST', `/messenger/conversations/${convId}/messages`, { token: pres, form: pc });
  const m3 = await D('POST', '/members', { token: pres, body: { fullName: 'Power Cut Test', address: 'Phase 3' } });
  desktop.child.kill('SIGKILL');
  const desktop2 = await startServer('desktop', { APP_MODE: 'desktop', PORTAL: 'officers', NODE_ENV: 'production' });
  const D2 = client(desktop2);
  const afterCut = await D2('GET', `/messenger/conversations/${convId}/messages`, { token: pres });
  check('desktop restarts after a hard kill and the president stays signed in', afterCut.status === 200);
  check('message saved right before the kill is still on the desktop', !!afterCut.data.messages?.find((m) => m.id === pcMsg.data.message.id));
  check('member added right before the kill is still on the desktop', (await D2('GET', `/members/${m3.data.member.id}`, { token: pres })).status === 200);
  const upl = await eventually(async () => {
    const r = await W2('GET', `/messenger/conversations/${convId}/messages`, { token: maria2.token });
    return r.data.messages?.find((m) => m.id === pcMsg.data.message.id) ? r : null;
  }, 40000);
  check('changes not yet uploaded at the kill are uploaded after restart', !!upl.value, `${upl.ms} ms`);

  // ── 7. A second officer PC installed offline, connected later ─────────────
  console.log('\n7. Second officer PC (installed offline, connected to the cloud later)');
  const pc2 = await startServer('desktop-pc2', { APP_MODE: 'desktop', PORTAL: 'officers', NODE_ENV: 'production', TURSO_DATABASE_URL: '', TURSO_AUTH_TOKEN: '', ALLOW_FILE_SYNC_URL: 'true' });
  const P2 = client(pc2);
  const offline = await P2('POST', '/auth/login', { body: { login: 'president', password: 'E2e-President-2026' } });
  check('offline PC: president signs in with the default account', offline.status === 200);
  const link = await P2('PUT', '/sync/config', { token: offline.data.token, body: { url: hubUrl, authToken: hubToken } });
  check('offline PC connects to the cloud', link.status === 200, link.data.error || '');
  const merged = await eventually(async () => {
    const r = await P2('POST', '/auth/login', { body: { login: 'president', password: 'E2e-President-2026' } });
    return r.status === 200 && r.data.user.id === officers.president.user.id ? r : null;
  }, 40000);
  check('it now uses the same president account as the first PC (no duplicate)', !!merged.value, `${merged.ms} ms`);
  const users2 = merged.value ? await P2('GET', '/users', { token: merged.value.data.token }) : { data: { users: [] } };
  const dupes = ['president', 'secretary', 'treasurer'].filter((n) => users2.data.users.filter((u) => u.username === n).length !== 1);
  check('exactly one of each officer account', dupes.length === 0, dupes.join(', '));
  const chats2 = merged.value ? await P2('GET', `/messenger/conversations/${convId}/messages`, { token: merged.value.data.token }) : { status: 0 };
  check('the president\'s chats are there on the second PC', chats2.status === 200 && chats2.data.messages?.length > 0);
  const faces2 = merged.value ? await P2('GET', `/faces/member/${m1.data.member.id}`, { token: merged.value.data.token }) : { data: {} };
  check("Maria's enrolled face is on the second PC too", faces2.data.profiles?.length === 1, JSON.stringify(faces2.data).slice(0, 120));

  console.log(`\n${results.length - failures}/${results.length} checks passed.`);
}

main()
  .catch((err) => { console.error('\nE2E crashed:', err); failures += 1; })
  .finally(async () => {
    for (const p of procs) { try { p.send ? p.kill() : p.kill(); } catch { /* gone */ } }
    await sleep(800);
    if (!failures) { try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* files may be locked briefly */ } }
    else console.log(`Logs kept in ${work}`);
    process.exit(failures ? 1 : 0);
  });
