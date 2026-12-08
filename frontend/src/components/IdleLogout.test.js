import { describe, it, expect } from 'vitest';
import { idleExpired, isScanningPage } from './IdleLogout.jsx';

describe('idle sign-out', () => {
  it('expires only after the configured minutes', () => {
    expect(idleExpired(0, 29 * 60_000, 30)).toBe(false);
    expect(idleExpired(0, 31 * 60_000, 30)).toBe(true);
  });
  it('0 minutes disables it', () => {
    expect(idleExpired(0, 10 * 3600_000, 0)).toBe(false);
  });
  it('never signs out the scanning station', () => {
    expect(isScanningPage('/live')).toBe(true);
    expect(isScanningPage('/sessions/abc-123/live')).toBe(true);
    expect(isScanningPage('/sessions/abc-123/manage')).toBe(false);
  });
});
