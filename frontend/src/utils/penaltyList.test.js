import { describe, it, expect } from 'vitest';
import { filterPenaltiesByQuery, buildPenaltyGroups, getMemberStatus } from './penaltyList.js';

const penalties = [
  { id: '1', fullName: 'Juan Dela Cruz', amount: 50 },
  { id: '2', fullName: 'Maria Santos', amount: 100 },
  { id: '3', fullName: 'Pedro Reyes', amount: 75 }
];

describe('filterPenaltiesByQuery', () => {
  it('returns all penalties for an empty query', () => {
    expect(filterPenaltiesByQuery(penalties, '')).toHaveLength(3);
    expect(filterPenaltiesByQuery(penalties, '   ')).toHaveLength(3);
  });

  it('filters by member name case-insensitively', () => {
    const result = filterPenaltiesByQuery(penalties, 'juan');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('1');
  });

  it('is case-insensitive and trims whitespace', () => {
    expect(filterPenaltiesByQuery(penalties, '  MARIA  ')[0].id).toBe('2');
  });

  it('returns no matches for an unknown query', () => {
    expect(filterPenaltiesByQuery(penalties, 'nonexistent')).toHaveLength(0);
  });
});

describe('buildPenaltyGroups', () => {
  it('returns an empty array for empty input', () => {
    expect(buildPenaltyGroups([])).toEqual([]);
  });

  it('(a) groups unpaid absences with totalPaid=0 and correct totalAmount', () => {
    const items = [
      { member_id: 'm1', fullName: 'Alice', amount: 100 },
      { member_id: 'm1', fullName: 'Alice', amount: 100 },
    ];
    const groups = buildPenaltyGroups(items);
    expect(groups).toHaveLength(1);
    expect(groups[0].totalPaid).toBe(0);
    expect(groups[0].totalAmount).toBe(200);
    expect(groups[0].sessions).toHaveLength(1);
    expect(groups[0].sessions[0].items).toHaveLength(2);
  });

  it('(b) groups a partially paid penalty correctly', () => {
    const items = [
      { member_id: 'm1', fullName: 'Bob', amount: 200, amount_paid: 50 },
    ];
    const groups = buildPenaltyGroups(items);
    expect(groups).toHaveLength(1);
    expect(groups[0].totalPaid).toBe(50);
    expect(groups[0].totalAmount).toBe(200);
  });

  it('(c) groups mixed statuses across multiple sessions for one member', () => {
    const items = [
      { member_id: 'm1', fullName: 'Carlos', amount: 100, amount_paid: 100 },
      { member_id: 'm1', fullName: 'Carlos', amount: 150, amount_paid: 0 },
    ];
    const groups = buildPenaltyGroups(items);
    expect(groups).toHaveLength(1);
    expect(groups[0].totalPaid).toBe(100);
    expect(groups[0].totalAmount).toBe(250);
  });

  it('separates members into distinct groups', () => {
    const items = [
      { member_id: 'm1', fullName: 'Alice', amount: 100, amount_paid: 100 },
      { member_id: 'm2', fullName: 'Bob', amount: 200, amount_paid: 0 },
      { member_id: 'm1', fullName: 'Alice', amount: 50, amount_paid: 0 },
    ];
    const groups = buildPenaltyGroups(items);
    expect(groups).toHaveLength(2);
    const alice = groups.find((g) => g.memberId === 'm1');
    const bob = groups.find((g) => g.memberId === 'm2');
    expect(alice.totalPaid).toBe(100);
    expect(alice.totalAmount).toBe(150);
    expect(bob.totalPaid).toBe(0);
    expect(bob.totalAmount).toBe(200);
  });

  it('treats missing amount_paid as 0', () => {
    const items = [
      { member_id: 'm1', fullName: 'Dan', amount: 300 },
    ];
    const groups = buildPenaltyGroups(items);
    expect(groups[0].totalPaid).toBe(0);
    expect(groups[0].totalAmount).toBe(300);
  });
});

describe('getMemberStatus', () => {
  it('returns clear when both paid and total are 0', () => {
    expect(getMemberStatus(0, 0)).toBe('clear');
  });

  it('returns unpaid when nothing is paid', () => {
    expect(getMemberStatus(0, 200)).toBe('unpaid');
  });

  it('returns partial when partially paid', () => {
    expect(getMemberStatus(50, 200)).toBe('partial');
  });

  it('returns paid when fully paid', () => {
    expect(getMemberStatus(200, 200)).toBe('paid');
  });

  it('returns paid when overpaid', () => {
    expect(getMemberStatus(300, 200)).toBe('paid');
  });
});