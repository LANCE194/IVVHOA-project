import { describe, it, expect } from 'vitest';
import { buildRows, formatBytes, initials, mergeMessages, seenBy, validateFiles, dayLabel, isImage } from './messenger.js';
import { __test } from '../security/protect.js';

const msg = (id, createdAt, senderId, extra = {}) => ({ id, createdAt, sender: { id: senderId }, kind: 'text', ...extra });

describe('messenger helpers', () => {
  it('formats sizes and initials', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(initials('Maria Clara Santos')).toBe('MS');
    expect(initials('')).toBe('?');
  });

  it('groups messages by day and sender runs', () => {
    const now = new Date('2026-12-09T12:00:00');
    const rows = buildRows([
      msg('a', '2026-12-08T09:00:00', 'u1'),
      msg('b', '2026-12-09T09:00:00', 'u1'),
      msg('c', '2026-12-09T09:01:00', 'u1'),
      msg('d', '2026-12-09T09:02:00', 'u2'),
      msg('e', '2026-12-09T09:30:00', 'u2')
    ], now);
    expect(rows.filter((r) => r.type === 'day').map((r) => r.label)).toEqual(['Yesterday', 'Today']);
    const starts = rows.filter((r) => r.type === 'message').map((r) => r.startsRun);
    expect(starts).toEqual([true, true, false, true, true]);
    expect(dayLabel('2026-12-09T01:00:00', now)).toBe('Today');
  });

  it('merges the latest page with older loaded messages', () => {
    const existing = [msg('1', '2026-01-01T00:00:00Z'), msg('2', '2026-01-02T00:00:00Z'), msg('3', '2026-01-03T00:00:00Z')];
    const latest = [msg('2', '2026-01-02T00:00:00Z', null, { body: 'edited' }), msg('3', '2026-01-03T00:00:00Z'), msg('4', '2026-01-04T00:00:00Z')];
    const merged = mergeMessages(existing, latest);
    expect(merged.map((m) => m.id)).toEqual(['1', '2', '3', '4']);
    expect(merged[1].body).toBe('edited');
  });

  it('computes "seen" from read receipts', () => {
    const m = { mine: true, createdAt: '2026-01-01T10:00:00Z' };
    const people = [{ id: 'me', name: 'Me', lastReadAt: '2026-01-01T11:00:00Z' }, { id: 'x', name: 'Ana', lastReadAt: '2026-01-01T10:30:00Z' }, { id: 'y', name: 'Ben', lastReadAt: '2026-01-01T09:00:00Z' }];
    expect(seenBy(m, people, 'me')).toEqual(['Ana']);
    expect(seenBy({ ...m, mine: false }, people, 'me')).toEqual([]);
  });

  it('rejects dangerous or oversized files before upload', () => {
    expect(validateFiles([{ name: 'a.exe', size: 10 }])).toMatch(/blocked/);
    expect(validateFiles([{ name: 'page.html', size: 10 }])).toMatch(/blocked/);
    expect(validateFiles([{ name: 'big.pdf', size: 11 * 1024 * 1024 }])).toMatch(/larger/);
    expect(validateFiles(Array.from({ length: 11 }, (_, i) => ({ name: `${i}.jpg`, size: 1 })))).toMatch(/up to 10/);
    expect(validateFiles([{ name: 'receipt.jpg', size: 1000 }, { name: 'minutes.docx', size: 2000 }])).toBeNull();
    expect(isImage({ mime: 'image/png' })).toBe(true);
    expect(isImage({ mime: 'image/svg+xml' })).toBe(false);
  });
});

describe('anti-inspection shortcuts', () => {
  const k = (key, mods = {}) => __test.isBlockedShortcut({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });
  it('blocks developer-tool and view-source shortcuts', () => {
    expect(k('F12')).toBe(true);
    expect(k('I', { ctrlKey: true, shiftKey: true })).toBe(true);
    expect(k('j', { ctrlKey: true, shiftKey: true })).toBe(true);
    expect(k('C', { metaKey: true, altKey: true })).toBe(true);
    expect(k('u', { ctrlKey: true })).toBe(true);
  });
  it('leaves normal typing and copy/paste alone', () => {
    expect(k('c', { ctrlKey: true })).toBe(false);
    expect(k('v', { ctrlKey: true })).toBe(false);
    expect(k('a')).toBe(false);
    expect(k('Enter')).toBe(false);
  });
});
