import { describe, it, expect } from 'vitest';
import { filterMembersByQuery } from './memberList.js';

const members = [
  { id: '1', full_name: 'Juan Dela Cruz', phone: '09171234567', email: 'juan@example.com', address: '123 Main St' },
  { id: '2', full_name: 'Maria Santos', phone: '09179876543', email: 'maria@example.com', address: '456 Oak Ave' },
  { id: '3', full_name: 'Pedro Reyes', phone: '09171112222', email: 'pedro@example.com', address: '789 Pine Rd' }
];

describe('filterMembersByQuery', () => {
  it('returns all members for an empty query', () => {
    expect(filterMembersByQuery(members, '')).toHaveLength(3);
    expect(filterMembersByQuery(members, '   ')).toHaveLength(3);
  });

  it('filters by full name case-insensitively', () => {
    const result = filterMembersByQuery(members, 'juan');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('1');
  });

  it('filters by phone number', () => {
    const result = filterMembersByQuery(members, '09179876543');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('2');
  });

  it('filters by email', () => {
    const result = filterMembersByQuery(members, 'pedro@example.com');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('3');
  });

  it('filters by address', () => {
    const result = filterMembersByQuery(members, 'oak');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('2');
  });

  it('is case-insensitive and trims whitespace', () => {
    expect(filterMembersByQuery(members, '  MARIA  ')[0].id).toBe('2');
  });

  it('returns no matches for an unknown query', () => {
    expect(filterMembersByQuery(members, 'nonexistent')).toHaveLength(0);
  });
});