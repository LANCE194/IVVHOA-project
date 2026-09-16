import { describe, it, expect } from 'vitest';
import {
  isPastSession,
  filterSessionsByQuery,
  statusLabel,
  statusBadgeInfo,
  groupSessions,
  selectLiveTarget
} from './sessionList.js';

const open = { id: '1', name: 'Annual Meeting', status: 'open', scheduled_start: '2026-08-20T09:00:00' };
const past = { id: '2', name: 'Fiesta', status: 'closed', scheduled_start: '2026-07-01T09:00:00' };
const upcomingFuture = { id: '3', name: 'Barangay Assembly', status: 'pending', scheduled_start: '2999-01-01T09:00:00' };
const upcomingPastDated = { id: '4', name: 'Old Assembly', status: 'pending', scheduled_start: '2026-07-01T09:00:00' };

describe('isPastSession', () => {
  it('treats a closed session as past', () => {
    expect(isPastSession(past)).toBe(true);
  });
  it('treats an open session as not past regardless of date', () => {
    expect(isPastSession(open)).toBe(false);
  });
  it('treats a pending session with a past date as past', () => {
    expect(isPastSession(upcomingPastDated)).toBe(true);
  });
  it('treats a pending session with a future date as not past', () => {
    expect(isPastSession(upcomingFuture)).toBe(false);
  });
});

describe('filterSessionsByQuery', () => {
  const sessions = [open, past, upcomingFuture];
  it('returns all sessions for an empty query', () => {
    expect(filterSessionsByQuery(sessions, '')).toHaveLength(3);
    expect(filterSessionsByQuery(sessions, '   ')).toHaveLength(3);
  });
  it('filters by name case-insensitively', () => {
    const result = filterSessionsByQuery(sessions, 'meeting');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('1');
  });
  it('is case-insensitive and trims whitespace', () => {
    expect(filterSessionsByQuery(sessions, '  FIESTA  ')[0].id).toBe('2');
  });
  it('returns no matches for an unknown query', () => {
    expect(filterSessionsByQuery(sessions, 'nonexistent')).toHaveLength(0);
  });
});

describe('statusLabel', () => {
  it('labels open sessions', () => {
    expect(statusLabel(open)).toBe('Open');
  });
  it('labels future pending sessions as Upcoming', () => {
    expect(statusLabel(upcomingFuture)).toBe('Upcoming');
  });
  it('labels closed/past sessions as Closed', () => {
    expect(statusLabel(past)).toBe('Closed');
    expect(statusLabel(upcomingPastDated)).toBe('Closed');
  });
});

describe('statusBadgeInfo', () => {
  it('maps statuses to badge classes', () => {
    expect(statusBadgeInfo(open)).toEqual({ label: 'Open', className: 'badge-success' });
    expect(statusBadgeInfo(upcomingFuture)).toEqual({ label: 'Upcoming', className: 'badge-info' });
    expect(statusBadgeInfo(past)).toEqual({ label: 'Closed', className: 'badge-default' });
  });
});

describe('groupSessions', () => {
  it('groups sessions into open, upcoming, and past', () => {
    const { open: gOpen, upcoming, past: gPast } = groupSessions([open, past, upcomingFuture, upcomingPastDated]);
    expect(gOpen.map((s) => s.id)).toEqual(['1']);
    expect(upcoming.map((s) => s.id)).toEqual(['3']);
    expect(gPast.map((s) => s.id).sort()).toEqual(['2', '4']);
  });
});

describe('selectLiveTarget', () => {
  it('returns single when exactly one session is open', () => {
    const result = selectLiveTarget([open, past]);
    expect(result.kind).toBe('single');
    expect(result.session.id).toBe('1');
  });
  it('returns multiple with all open sessions when more than one is open', () => {
    const secondOpen = { id: '5', name: 'Extra', status: 'open', scheduled_start: '2026-08-21T09:00:00' };
    const result = selectLiveTarget([open, secondOpen, past]);
    expect(result.kind).toBe('multiple');
    expect(result.sessions.map((s) => s.id).sort()).toEqual(['1', '5']);
  });
  it('returns none when no session is open', () => {
    expect(selectLiveTarget([past, upcomingFuture])).toEqual({ kind: 'none' });
  });
  it('returns none for an empty list', () => {
    expect(selectLiveTarget([])).toEqual({ kind: 'none' });
  });
});