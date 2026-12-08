import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import XLSX from 'xlsx';
import { startTestServer } from './helpers.js';
import { normalizePhPhone } from '../services/smsService.js';

let t;
let token;
let base;

beforeAll(async () => {
  t = await startTestServer();
  base = `http://127.0.0.1:${t.server.address().port}/api`;
  token = (await t.call('POST', '/setup', { body: { fullName: 'Admin', email: 'a@x.ph', password: 'Strong123pass' } })).data.token;
});
afterAll(() => t.close());

async function upload(content, filename, dryRun) {
  const form = new FormData();
  form.append('file', new Blob([content]), filename);
  const res = await fetch(`${base}/members/import${dryRun ? '?dryRun=true' : ''}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  return { status: res.status, data: await res.json() };
}

const csv = [
  'Homeowner,Blk/Lot,Contact No.,E-mail,Status',
  'Juan Dela Cruz,"Blk 1 Lot 2",0917 123 4567,JUAN@x.ph,active',
  'Maria Santos,Blk 3 Lot 4,,,inactive',
  'juan  dela cruz,blk 1 lot 2,,,',          // duplicate of row 2 (case/spacing)
  ',Blk 9 Lot 9,,,',                          // missing name
  'Bad Email,Blk 5,,not-an-email,',
  ',,,,'                                      // blank row ignored
].join('\n');

describe('member import', () => {
  it('previews without writing anything', async () => {
    const r = await upload(csv, 'members.csv', true);
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ dryRun: true, total: 5, create: 2, skip: 1, errors: 2 });
    expect(r.data.columns.detected).toMatchObject({ full_name: 'Homeowner', address: 'Blk/Lot', phone: 'Contact No.', email: 'E-mail' });
    expect((await t.call('GET', '/members', { token })).data.members).toHaveLength(0);
  });

  it('imports new members with QR codes and skips existing ones next time', async () => {
    const r = await upload(csv, 'members.csv', false);
    expect(r.data.created).toBe(2);
    const { members } = (await t.call('GET', '/members', { token })).data;
    const juan = members.find((m) => m.full_name === 'Juan Dela Cruz');
    expect(juan).toMatchObject({ email: 'juan@x.ph', address: 'Blk 1 Lot 2', status: 'active' });
    expect(juan.qr_code_id).toBeTruthy();
    expect(members.find((m) => m.full_name === 'Maria Santos').status).toBe('inactive');

    const again = await upload(csv, 'members.csv', true);
    expect(again.data.create).toBe(0);
  });

  it('reads Excel files with first/last name columns', async () => {
    const ws = XLSX.utils.aoa_to_sheet([['Last Name', 'First Name', 'Address'], ['Reyes', 'Jose', 'Blk 7 Lot 1']]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'List');
    const r = await upload(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), 'list.xlsx', false);
    expect(r.data.created).toBe(1);
  });

  it('explains a file without a name column', async () => {
    const r = await upload('Address,Phone\nBlk 1,0917', 'x.csv', true);
    expect(r.status).toBe(400);
    expect(r.data.error).toMatch(/name column/);
  });
});

describe('messaging', () => {
  it('normalizes Philippine mobile numbers', () => {
    expect(normalizePhPhone('0917 123 4567')).toBe('09171234567');
    expect(normalizePhPhone('+63 917-123-4567')).toBe('09171234567');
    expect(normalizePhPhone('12345')).toBeNull();
  });

  it('reports unconfigured email honestly on forgot-password', async () => {
    const r = await t.call('POST', '/password/forgot', { body: { email: 'a@x.ph' } });
    expect(r.data.emailConfigured).toBe(false);
    const status = await t.call('GET', '/notifications/status', { token });
    expect(status.data).toEqual({ email: false, sms: false });
  });
});

describe('settings validation', () => {
  it('rejects non-numeric amounts', async () => {
    const r = await t.call('PUT', '/settings', { token, body: { penalty_late_amount: 'abc' } });
    expect(r.status).toBe(400);
    const ok = await t.call('PUT', '/settings', { token, body: { session_timeout_minutes: '0' } });
    expect(ok.data.settings.session_timeout_minutes).toBe('0');
  });
});
