import { describe, it, expect } from 'vitest';
import {
  mapAbsenceToPenaltyRow,
  mapPenaltyToRow,
  isRowSettled,
  getAbsenceRowActions
} from './absenceRow.js';

describe('mapAbsenceToPenaltyRow', () => {
  it('maps an absence without a penalty, defaulting status to unpaid', () => {
    const absence = {
      attendance_id: 'a1',
      member_id: 'm1',
      full_name: 'Alice Absent',
      amount: 150,
      amount_paid: null,
      penalty_status: null,
      penalty_id: null
    };
    const row = mapAbsenceToPenaltyRow(absence);
    expect(row.id).toBe('absence-a1');
    expect(row.member_id).toBe('m1');
    expect(row.fullName).toBe('Alice Absent');
    expect(row.amount).toBe(150);
    expect(row.amount_paid).toBe(0);
    expect(row.status).toBe('unpaid');
    expect(row.attendance_id).toBe('a1');
    expect(row.isAbsenceWithoutPenalty).toBe(true);
  });

  it('maps an absence with an existing unpaid penalty', () => {
    const absence = {
      attendance_id: 'a2',
      member_id: 'm2',
      full_name: 'Bob Late',
      amount: 100,
      amount_paid: 0,
      penalty_status: 'unpaid',
      penalty_id: 'p1'
    };
    const row = mapAbsenceToPenaltyRow(absence);
    expect(row.id).toBe('p1');
    expect(row.amount).toBe(100);
    expect(row.amount_paid).toBe(0);
    expect(row.status).toBe('unpaid');
    expect(row.isAbsenceWithoutPenalty).toBe(false);
  });

  it('maps an absence with a partially-paid penalty', () => {
    const absence = {
      attendance_id: 'a3',
      member_id: 'm3',
      full_name: 'Carol Partial',
      amount: 200,
      amount_paid: 50,
      penalty_status: 'partial',
      penalty_id: 'p2'
    };
    const row = mapAbsenceToPenaltyRow(absence);
    expect(row.amount_paid).toBe(50);
    expect(row.status).toBe('partial');
    expect(row.isAbsenceWithoutPenalty).toBe(false);
  });

  it('maps an absence with a paid penalty', () => {
    const absence = {
      attendance_id: 'a4',
      member_id: 'm4',
      full_name: 'Dave Paid',
      amount: 150,
      amount_paid: 150,
      penalty_status: 'paid',
      penalty_id: 'p3'
    };
    const row = mapAbsenceToPenaltyRow(absence);
    expect(row.status).toBe('paid');
    expect(row.amount_paid).toBe(150);
  });

  it('always converts amount to a number regardless of input type', () => {
    const row = mapAbsenceToPenaltyRow({
      attendance_id: 'a5',
      member_id: 'm5',
      full_name: 'Eve',
      amount: '150',
      amount_paid: '25',
      penalty_status: 'partial',
      penalty_id: 'p4'
    });
    expect(typeof row.amount).toBe('number');
    expect(typeof row.amount_paid).toBe('number');
    expect(row.amount).toBe(150);
    expect(row.amount_paid).toBe(25);
  });
});

describe('mapPenaltyToRow', () => {
  it('maps full_name to fullName while preserving other fields', () => {
    const penalty = {
      id: 'p1',
      member_id: 'm1',
      full_name: 'Alice Absent',
      amount: 150,
      amount_paid: 0,
      status: 'unpaid',
      session_name: 'Session A'
    };
    const row = mapPenaltyToRow(penalty);
    expect(row.fullName).toBe('Alice Absent');
    expect(row.id).toBe('p1');
    expect(row.member_id).toBe('m1');
    expect(row.amount).toBe(150);
    expect(row.amount_paid).toBe(0);
    expect(row.status).toBe('unpaid');
    expect(row.session_name).toBe('Session A');
  });

  it('does not mutate the original penalty object', () => {
    const penalty = { id: 'p2', full_name: 'Bob Late' };
    mapPenaltyToRow(penalty);
    expect(penalty.fullName).toBeUndefined();
    expect(penalty.full_name).toBe('Bob Late');
  });
});

describe('isRowSettled', () => {
  it('returns true for paid status', () => {
    expect(isRowSettled({ status: 'paid' })).toBe(true);
  });

  it('returns true for waived status', () => {
    expect(isRowSettled({ status: 'waived' })).toBe(true);
  });

  it('returns false for unpaid status', () => {
    expect(isRowSettled({ status: 'unpaid' })).toBe(false);
  });

  it('returns false for partial status', () => {
    expect(isRowSettled({ status: 'partial' })).toBe(false);
  });
});

describe('getAbsenceRowActions', () => {
  it('returns no actions for absences without a penalty', () => {
    const row = mapAbsenceToPenaltyRow({
      attendance_id: 'a1',
      member_id: 'm1',
      full_name: 'Alice',
      amount: 150,
      amount_paid: null,
      penalty_status: null,
      penalty_id: null
    });
    expect(getAbsenceRowActions(row)).toEqual({});
  });

  it('returns pay and remove for an unpaid penalty row', () => {
    const row = mapAbsenceToPenaltyRow({
      attendance_id: 'a2',
      member_id: 'm2',
      full_name: 'Bob',
      amount: 100,
      amount_paid: 0,
      penalty_status: 'unpaid',
      penalty_id: 'p1'
    });
    expect(getAbsenceRowActions(row)).toEqual({ canPay: true, canRemove: true });
  });

  it('returns pay and remove for a partial penalty row', () => {
    const row = mapAbsenceToPenaltyRow({
      attendance_id: 'a3',
      member_id: 'm3',
      full_name: 'Carol',
      amount: 200,
      amount_paid: 50,
      penalty_status: 'partial',
      penalty_id: 'p2'
    });
    expect(getAbsenceRowActions(row)).toEqual({ canPay: true, canRemove: true });
  });

  it('hides pay but keeps remove for a paid penalty row', () => {
    const row = mapAbsenceToPenaltyRow({
      attendance_id: 'a4',
      member_id: 'm4',
      full_name: 'Dave',
      amount: 150,
      amount_paid: 150,
      penalty_status: 'paid',
      penalty_id: 'p3'
    });
    expect(getAbsenceRowActions(row)).toEqual({ canPay: false, canRemove: true });
  });

  it('hides pay but keeps remove for a waived penalty row', () => {
    const row = mapAbsenceToPenaltyRow({
      attendance_id: 'a5',
      member_id: 'm5',
      full_name: 'Eve',
      amount: 150,
      amount_paid: 0,
      penalty_status: 'waived',
      penalty_id: 'p4'
    });
    expect(getAbsenceRowActions(row)).toEqual({ canPay: false, canRemove: true });
  });
});
