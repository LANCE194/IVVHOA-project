import { describe, it, expect } from 'vitest';
import { filterPenaltiesByQuery } from './penaltyList.js';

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