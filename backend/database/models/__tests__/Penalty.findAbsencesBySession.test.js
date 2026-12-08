import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '../../test/setup.js';
import { Penalty } from '../Penalty.js';

const DEFAULT_ABSENT_AMOUNT = 150;

beforeAll(() => {
  db.prepare('INSERT INTO users (id, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run('u1', 'admin@test.local', 'hash', 'admin');

  const members = [
    ['m-alice', 'Alice Abent'],
    ['m-bob', 'Bob Present'],
    ['m-charlie', 'Charlie Late'],
    ['m-diana', 'Diana Delinquent'],
    ['m-eve', 'Eve Absent'],
    ['m-frank', 'Frank Archived']
  ];
  for (const [id, name] of members) {
    db.prepare('INSERT INTO members (id, full_name, status) VALUES (?, ?, ?)')
      .run(id, name, 'active');
  }

  db.prepare(`
    INSERT INTO sessions (id, name, scheduled_start, status, created_by, absent_penalty_amount)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run('s-clearance', 'Clearance Meeting', '2026-08-15T09:00:00', 'closed', 'u1', 100);

  db.prepare(`
    INSERT INTO sessions (id, name, scheduled_start, status, created_by, absent_penalty_amount)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run('s-townhall', 'Town Hall', '2026-08-10T09:00:00', 'closed', 'u1', null);

  db.prepare(`
    INSERT INTO sessions (id, name, scheduled_start, status, created_by, absent_penalty_amount)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run('s-committee', 'Committee Meeting', '2026-08-05T09:00:00', 'closed', 'u1', 200);

  const attendances = [
    ['a-alice', 's-clearance', 'm-alice', 'absent'],
    ['a-diana', 's-clearance', 'm-diana', 'absent'],
    ['a-bob', 's-clearance', 'm-bob', 'present'],
    ['a-charlie', 's-clearance', 'm-charlie', 'late'],
    ['a-eve', 's-townhall', 'm-eve', 'absent'],
    ['a-frank', 's-committee', 'm-frank', 'absent']
  ];
  for (const [id, sessionId, memberId, status] of attendances) {
    db.prepare(
      'INSERT INTO attendance (id, session_id, member_id, status) VALUES (?, ?, ?, ?)'
    ).run(id, sessionId, memberId, status);
  }

  db.prepare(`
    INSERT INTO penalties (id, member_id, session_id, attendance_id, reason, amount, amount_paid, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run('p-alice', 'm-alice', 's-clearance', 'a-alice', 'absent', 100, 0, 'unpaid');

  db.prepare(`
    INSERT INTO penalties (id, member_id, session_id, attendance_id, reason, amount, amount_paid, status, archived)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('p-frank-archived', 'm-frank', 's-committee', 'a-frank', 'absent', 200, 0, 'unpaid', 1);
});

describe('Penalty.findAbsencesBySession', () => {
  it('returns only absent members for the given session', () => {
    const result = Penalty.findAbsencesBySession('s-clearance', DEFAULT_ABSENT_AMOUNT);
    expect(result).toHaveLength(2);
    expect(result.map(r => r.full_name)).toEqual(['Alice Abent', 'Diana Delinquent']);
  });

  it('excludes present and late attendees', () => {
    const result = Penalty.findAbsencesBySession('s-clearance', DEFAULT_ABSENT_AMOUNT);
    expect(result.find(r => r.full_name === 'Bob Present')).toBeUndefined();
    expect(result.find(r => r.full_name === 'Charlie Late')).toBeUndefined();
  });

  it('includes existing penalty details when a penalty exists', () => {
    const result = Penalty.findAbsencesBySession('s-clearance', DEFAULT_ABSENT_AMOUNT);
    const alice = result.find(r => r.full_name === 'Alice Abent');
    expect(alice.penalty_id).toBe('p-alice');
    expect(alice.amount).toBe(100);
    expect(alice.amount_paid).toBe(0);
    expect(alice.penalty_status).toBe('unpaid');
  });

  it('uses session absent_penalty_amount when no penalty exists', () => {
    const result = Penalty.findAbsencesBySession('s-clearance', DEFAULT_ABSENT_AMOUNT);
    const diana = result.find(r => r.full_name === 'Diana Delinquent');
    expect(diana.penalty_id).toBeNull();
    expect(diana.amount).toBe(100);
    expect(diana.amount_paid).toBe(0);
    expect(diana.penalty_status).toBe('unpaid');
  });

  it('falls back to default amount when session absent_penalty_amount is null', () => {
    const result = Penalty.findAbsencesBySession('s-townhall', DEFAULT_ABSENT_AMOUNT);
    const eve = result.find(r => r.full_name === 'Eve Absent');
    expect(eve.penalty_id).toBeNull();
    expect(eve.amount).toBe(150);
  });

  it('excludes archived penalties from the join', () => {
    const result = Penalty.findAbsencesBySession('s-committee', DEFAULT_ABSENT_AMOUNT);
    const frank = result.find(r => r.full_name === 'Frank Archived');
    expect(frank.penalty_id).toBeNull();
    expect(frank.amount).toBe(200);
  });

  it('returns an empty array for a session with no absences', () => {
    const result = Penalty.findAbsencesBySession('does-not-exist', DEFAULT_ABSENT_AMOUNT);
    expect(result).toHaveLength(0);
  });
});
