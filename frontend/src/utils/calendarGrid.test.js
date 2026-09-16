import { describe, it, expect } from 'vitest';
import { daysInMonth, startOfWeekday, buildCalendarMatrix, buildSessionSpans } from './calendarGrid.js';

describe('daysInMonth', () => {
  it('returns 31 for January', () => {
    expect(daysInMonth(2026, 0)).toBe(31);
  });

  it('returns 28 for February in a non-leap year', () => {
    expect(daysInMonth(2026, 1)).toBe(28);
  });

  it('returns 29 for February in a leap year', () => {
    expect(daysInMonth(2024, 1)).toBe(29);
  });

  it('returns 30 for April', () => {
    expect(daysInMonth(2026, 3)).toBe(30);
  });
});

describe('startOfWeekday', () => {
  it('returns 0 for a Sunday', () => {
    expect(startOfWeekday(2026, 2)).toBe(0);
  });

  it('returns 1 for a Monday', () => {
    expect(startOfWeekday(2026, 5)).toBe(1);
  });
});

describe('buildCalendarMatrix', () => {
  it('returns 6 weeks of 7 cells for a month starting on Saturday', () => {
    const weeks = buildCalendarMatrix(2026, 7);
    expect(weeks).toHaveLength(6);
    weeks.forEach((week) => expect(week).toHaveLength(7));
  });

  it('marks leading cells as out of month', () => {
    const weeks = buildCalendarMatrix(2026, 0);
    const firstWeek = weeks[0];
    expect(firstWeek[0].inMonth).toBe(false);
    expect(firstWeek[0].day).toBeNull();
  });

  it('contains all days of the month in order', () => {
    const weeks = buildCalendarMatrix(2026, 0);
    const days = weeks.flat().filter((cell) => cell.inMonth).map((cell) => cell.day);
    expect(days).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
  });

  it('pads the final week to a full 7 cells', () => {
    const weeks = buildCalendarMatrix(2026, 1);
    const lastWeek = weeks[weeks.length - 1];
    expect(lastWeek).toHaveLength(7);
    expect(lastWeek.some((cell) => cell.inMonth)).toBe(true);
  });
});

describe('buildSessionSpans', () => {
  it('returns a single-day span for a session with no end date', () => {
    const spans = buildSessionSpans([{ id: 1, scheduled_start: '2026-08-14T09:00:00' }], 2026, 7);
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({ weekIndex: 2, startCol: 5, endCol: 5, stackIndex: 0 });
  });

  it('spans a multi-day session within one week across columns', () => {
    const spans = buildSessionSpans([{ id: 1, scheduled_start: '2026-08-14T09:00:00', scheduled_end: '2026-08-15T18:00:00' }], 2026, 7);
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({ weekIndex: 2, startCol: 5, endCol: 6, stackIndex: 0 });
  });

  it('splits a multi-week session into one segment per week', () => {
    const spans = buildSessionSpans([{ id: 1, scheduled_start: '2026-08-14T09:00:00', scheduled_end: '2026-08-18T18:00:00' }], 2026, 7);
    expect(spans).toHaveLength(2);
    expect(spans[0]).toMatchObject({ weekIndex: 2, startCol: 5, endCol: 6 });
    expect(spans[1]).toMatchObject({ weekIndex: 3, startCol: 0, endCol: 2 });
  });

  it('skips sessions entirely outside the month', () => {
    const spans = buildSessionSpans([{ id: 1, scheduled_start: '2026-09-01T09:00:00', scheduled_end: '2026-09-02T18:00:00' }], 2026, 7);
    expect(spans).toHaveLength(0);
  });

  it('clamps a session that starts before the month to the month start', () => {
    const spans = buildSessionSpans([{ id: 1, scheduled_start: '2026-07-30T09:00:00', scheduled_end: '2026-08-02T18:00:00' }], 2026, 7);
    expect(spans).toHaveLength(2);
    expect(spans[0]).toMatchObject({ weekIndex: 0, startCol: 6, endCol: 6 });
    expect(spans[1]).toMatchObject({ weekIndex: 1, startCol: 0, endCol: 0 });
  });

  it('gives overlapping sessions distinct stack indexes', () => {
    const spans = buildSessionSpans([
      { id: 1, scheduled_start: '2026-08-14T09:00:00', scheduled_end: '2026-08-15T18:00:00' },
      { id: 2, scheduled_start: '2026-08-15T09:00:00' }
    ], 2026, 7);
    const byId = Object.fromEntries(spans.map((s) => [s.session.id, s.stackIndex]));
    expect(byId[1]).not.toBe(byId[2]);
  });
});