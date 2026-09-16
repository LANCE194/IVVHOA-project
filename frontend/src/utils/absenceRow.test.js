import { describe, it, expect } from 'vitest';
import {
  mapAbsenceToPenaltyRow,
  mapPenaltyToRow,
  getAbsenceRowActions
} from './absenceRow.js';

describe('mapAbsenceToPenaltyRow', () => {
  it('maps an absence without a penalty', () => {
    const absence = {
      attendance_id: 'a1',
      member_id: 'm1',
      full_name: 'Alice Absent',
      amount: 150,
      penalty_id: null
    };
    const row = mapAbsenceToPenaltyRow(absence);
    expect(row.id).toBe('absence-a1');
    expect(row.member_id).toBe('m1');
    expect(row.fullName).toBe('Alice Absent');
    expect(row.amount).toBe(150);
    expect(row.attendance_id).toBe('a1');
    expect(row.isAbsenceWithoutPenalty).toBe(true);
  });

  it('maps an absence with an existing penalty', () => {
    const absence = {
      attendance_id: 'a2',
      member_id: 'm2',
      full_name: 'Bob Late',
      amount: 100,
      penalty_id: 'p1'
    };
    const row = mapAbsenceToPenaltyRow(absence);
    expect(row.id).toBe('p1');
    expect(row.amount).toBe(100);
    expect(row.isAbsenceWithoutPenalty).toBe(false);
  });

  it('always converts amount to a number regardless of input type', () => {
    const row = mapAbsenceToPenaltyRow({
      attendance_id: 'a5',
      member_id: 'm5',
      full_name: 'Eve',
      amount: '150',
      penalty_id: 'p4'
    });
    expect(typeof row.amount).toBe('number');
    expect(row.amount).toBe(150);
  });
});

describe('mapPenaltyToRow', () => {
  it('maps full_name to fullName while preserving other fields', () => {
    const penalty = {
      id: 'p1',
      member_id: 'm1',
      full_name: 'Alice Absent',
      amount: 150,
      session_name: 'Session A'
    };
    const row = mapPenaltyToRow(penalty);
    expect(row.fullName).toBe('Alice Absent');
    expect(row.id).toBe('p1');
    expect(row.member_id).toBe('m1');
    expect(row.amount).toBe(150);
    expect(row.session_name).toBe('Session A');
  });

  it('does not mutate the original penalty object', () => {
    const penalty = { id: 'p2', full_name: 'Bob Late' };
    mapPenaltyToRow(penalty);
    expect(penalty.fullName).toBeUndefined();
    expect(penalty.full_name).toBe('Bob Late');
  });
});

describe('getAbsenceRowActions', () => {
  it('returns no actions for absences without a penalty', () => {
    const row = mapAbsenceToPenaltyRow({
      attendance_id: 'a1',
      member_id: 'm1',
      full_name: 'Alice',
      amount: 150,
      penalty_id: null
    });
    expect(getAbsenceRowActions(row)).toEqual({});
  });

  it('returns remove for a penalty row', () => {
    const row = mapAbsenceToPenaltyRow({
      attendance_id: 'a2',
      member_id: 'm2',
      full_name: 'Bob',
      amount: 100,
      penalty_id: 'p1'
    });
    expect(getAbsenceRowActions(row)).toEqual({ canRemove: true });
  });
});
