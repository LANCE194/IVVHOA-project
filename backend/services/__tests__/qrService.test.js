import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '../../database/test/setup.js';
import { Member } from '../../database/models/Member.js';
import { qrService } from '../qrService.js';

beforeAll(() => {
  db.prepare('INSERT INTO users (id, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run('u-qr', 'qr@test.local', 'hash', 'admin');
});

describe('qrService.generateForMember', () => {
  it('populates qr_code_id on the newly created member', () => {
    const member = Member.create({ fullName: 'QR Alice', address: '1 Lane', phone: '111', email: 'a@test.local' });
    const qr = qrService.generateForMember(member.id);

    const latestMember = Member.findById(member.id);
    expect(latestMember.qr_code_id).toBe(qr.id);
    expect(latestMember.qr_code_id).toBeTruthy();
  });

  it('creates an active qr_codes row tied to the member', () => {
    const member = Member.create({ fullName: 'QR Bob', address: '2 Lane', phone: '222', email: 'b@test.local' });
    const qr = qrService.generateForMember(member.id);

    const row = db.prepare('SELECT * FROM qr_codes WHERE id = ?').get(qr.id);
    expect(row).toBeTruthy();
    expect(row.member_id).toBe(member.id);
    expect(row.is_active).toBe(1);
    expect(row.code_value).toBe(qr.codeValue);
  });

  it('returns memberId, id, and codeValue', () => {
    const member = Member.create({ fullName: 'QR Carol', address: '3 Lane', phone: '333', email: 'c@test.local' });
    const qr = qrService.generateForMember(member.id);

    expect(qr.memberId).toBe(member.id);
    expect(qr.id).toBeTruthy();
    expect(qr.codeValue).toContain(member.id);
  });

  it('does not double-create QR rows when called twice for the same member', () => {
    const member = Member.create({ fullName: 'QR Dave', address: '4 Lane', phone: '444', email: 'd@test.local' });
    qrService.generateForMember(member.id);
    qrService.generateForMember(member.id);

    const rows = db.prepare('SELECT * FROM qr_codes WHERE member_id = ?').all(member.id);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.is_active === 1)).toBe(true);
    expect(Member.findById(member.id).qr_code_id).toBe(rows[1].id);
  });
});