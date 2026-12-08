import XLSX from 'xlsx';
import { db } from '../database/db.js';
import { Member } from '../database/models/Member.js';
import { qrService } from './qrService.js';

// Bulk import of the association's real member list from CSV/Excel.
// Column names are matched loosely so an existing spreadsheet usually works
// as-is (e.g. "Name", "Homeowner", "Contact No.", "Blk/Lot").
const HEADER_ALIASES = {
  full_name: ['full name', 'fullname', 'name', 'member', 'member name', 'homeowner', 'homeowner name', 'owner', 'owner name'],
  first_name: ['first name', 'firstname', 'given name'],
  middle_name: ['middle name', 'middle initial', 'mi', 'm.i.'],
  last_name: ['last name', 'lastname', 'surname', 'family name'],
  address: ['address', 'home address', 'house address', 'residence', 'blk/lot', 'block/lot', 'blk lot', 'block lot', 'lot', 'unit'],
  phone: ['phone', 'phone number', 'mobile', 'mobile number', 'mobile no', 'contact', 'contact number', 'contact no', 'cellphone', 'cp', 'cp no', 'cell'],
  email: ['email', 'e-mail', 'email address'],
  household_id: ['household', 'household id', 'household no', 'household number'],
  proxy_name: ['proxy', 'proxy name', 'representative', 'authorized representative'],
  status: ['status', 'membership status']
};

const norm = (s) => String(s ?? '').toLowerCase().replace(/[._#:]/g, ' ').replace(/\s+/g, ' ').trim();
const clean = (v) => {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  return s || null;
};
const key = (name, address) => `${norm(name)}|${norm(address)}`;

function mapHeaders(headers) {
  const map = {};
  for (const h of headers) {
    const n = norm(h);
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (!map[field] && aliases.includes(n)) map[field] = h;
    }
  }
  return map;
}

export function parseMemberFile(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false, raw: false });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new Error('The file has no sheets.');
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });
  if (!rows.length) throw new Error('The file has no data rows.');
  const headers = Object.keys(rows[0]);
  const map = mapHeaders(headers);
  if (!map.full_name && !(map.first_name && map.last_name)) {
    throw new Error(`Couldn't find a name column. Found columns: ${headers.join(', ')}. Use "Full Name" (or "First Name" + "Last Name").`);
  }
  return { rows, map, headers };
}

export function planImport(buffer) {
  const { rows, map, headers } = parseMemberFile(buffer);
  const existing = new Set(db.prepare('SELECT full_name, address FROM members').all().map((m) => key(m.full_name, m.address)));
  const seen = new Set();
  const plan = [];

  rows.forEach((row, i) => {
    const rowNo = i + 2; // header is row 1
    const name = map.full_name
      ? clean(row[map.full_name])
      : clean([row[map.first_name], row[map.middle_name] && map.middle_name ? row[map.middle_name] : '', row[map.last_name]].filter(Boolean).join(' '));
    const record = {
      row: rowNo,
      fullName: name,
      address: map.address ? clean(row[map.address]) : null,
      phone: map.phone ? clean(row[map.phone]) : null,
      email: map.email ? clean(row[map.email])?.toLowerCase() ?? null : null,
      householdId: map.household_id ? clean(row[map.household_id]) : null,
      proxyName: map.proxy_name ? clean(row[map.proxy_name]) : null,
      status: map.status && /inactive/i.test(String(row[map.status])) ? 'inactive' : 'active'
    };
    const isBlank = Object.values(row).every((v) => !String(v ?? '').trim());
    if (isBlank) return;
    if (!record.fullName) return plan.push({ ...record, action: 'error', reason: 'Missing name' });
    if (record.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email)) {
      return plan.push({ ...record, action: 'error', reason: `Invalid email: ${record.email}` });
    }
    const k = key(record.fullName, record.address);
    if (existing.has(k)) return plan.push({ ...record, action: 'skip', reason: 'Already a member' });
    if (seen.has(k)) return plan.push({ ...record, action: 'skip', reason: 'Duplicate row in file' });
    seen.add(k);
    plan.push({ ...record, action: 'create' });
  });

  return {
    columns: { detected: map, all: headers },
    total: plan.length,
    create: plan.filter((p) => p.action === 'create').length,
    skip: plan.filter((p) => p.action === 'skip').length,
    errors: plan.filter((p) => p.action === 'error').length,
    rows: plan
  };
}

export function commitImport(buffer) {
  const plan = planImport(buffer);
  const created = db.transaction(() => {
    let n = 0;
    for (const r of plan.rows) {
      if (r.action !== 'create') continue;
      const member = Member.create({
        fullName: r.fullName, address: r.address, phone: r.phone, email: r.email,
        householdId: r.householdId, proxyName: r.proxyName
      });
      if (r.status === 'inactive') Member.update(member.id, { status: 'inactive' });
      qrService.generateForMember(member.id);
      n += 1;
    }
    return n;
  })();
  return { ...plan, created, rows: undefined };
}

export const IMPORT_TEMPLATE_CSV = [
  'Full Name,Address,Phone,Email,Household ID,Proxy Name,Status',
  'Juan Dela Cruz,"Blk 1 Lot 2, Phase 1",09171234567,juan@example.com,,,active'
].join('\r\n');
