import { describe, it, expect, beforeEach, vi } from 'vitest';
import { queueScan, pendingScans, flushScans } from './offlineScans.js';

describe('offline scan queue', () => {
  beforeEach(() => localStorage.clear());

  it('queues scans per session and ignores duplicates', () => {
    queueScan({ sessionId: 's1', qrValue: 'A', type: 'check-in' });
    queueScan({ sessionId: 's1', qrValue: 'A', type: 'check-in' });
    queueScan({ sessionId: 's2', qrValue: 'B', type: 'check-in' });
    expect(pendingScans('s1')).toHaveLength(1);
    expect(pendingScans()).toHaveLength(2);
    expect(pendingScans('s1')[0].clientTimestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('drops scans older than three days', () => {
    localStorage.setItem('ivvhoa_offline_scans', JSON.stringify([
      { sessionId: 's1', qrValue: 'old', type: 'check-in', clientTimestamp: '2000-01-01T00:00:00Z' }
    ]));
    expect(pendingScans()).toHaveLength(0);
  });

  it('empties the queue after the server accepts the batch', async () => {
    queueScan({ sessionId: 's1', qrValue: 'A', type: 'check-in' });
    queueScan({ sessionId: 's1', qrValue: 'bad', type: 'check-in' });
    const api = {
      syncOfflineScans: vi.fn(async (scans) => ({
        results: scans.map((scan) => (scan.qrValue === 'bad' ? { ok: false, scan, error: 'No member' } : { ok: true, scan }))
      }))
    };
    const result = await flushScans(api);
    expect(result.sent).toBe(1);
    expect(result.failed[0].error).toBe('No member');
    expect(pendingScans()).toHaveLength(0);
  });

  it('keeps the queue when the server is still unreachable', async () => {
    queueScan({ sessionId: 's1', qrValue: 'A', type: 'check-in' });
    const api = { syncOfflineScans: vi.fn(async () => { throw Object.assign(new Error('offline'), { status: 0 }); }) };
    await expect(flushScans(api)).rejects.toThrow('offline');
    expect(pendingScans()).toHaveLength(1);
  });
});
