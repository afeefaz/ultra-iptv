import type { PlaylistRecord } from '@ultra/core';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./catalog', () => ({ catalog: () => ({ call: async () => undefined }), onCatalogEvent: () => () => undefined, takeMoveToFiles: async () => false }));

const { SERVER_ERROR_PAUSE_MS, shouldAutoRefresh } = await import('./playlists');

const NOW = 1_800_000_000_000;
const HOUR = 60 * 60 * 1000;
const stale = { id: 'p', refreshHours: 24, lastSync: NOW - 48 * HOUR, lastAttempt: NOW - 60_000 } as PlaylistRecord;

describe('shouldAutoRefresh', () => {
  it('updates an old list by itself', () => {
    expect(shouldAutoRefresh(stale, NOW)).toBe(true);
    expect(shouldAutoRefresh({ ...stale, lastSync: NOW - HOUR }, NOW)).toBe(false);
  });

  it('waits 30 minutes after the server refused or did not answer', () => {
    const refused = { ...stale, lastError: { code: 'http' as const, status: 513, message: 'HTTP 513' } };
    expect(shouldAutoRefresh(refused, NOW)).toBe(false);
    expect(shouldAutoRefresh({ ...refused, lastAttempt: NOW - SERVER_ERROR_PAUSE_MS }, NOW)).toBe(true);
    expect(shouldAutoRefresh({ ...stale, lastError: { code: 'timeout', message: 'No response' } }, NOW)).toBe(false);
  });

  it('tries again after other errors, like a wrong address', () => {
    expect(shouldAutoRefresh({ ...stale, lastError: { code: 'http', status: 404, message: 'HTTP 404' } }, NOW)).toBe(true);
  });

  it('waits for Refresh after Stop', () => {
    expect(shouldAutoRefresh({ ...stale, lastError: { code: 'cancelled', message: 'Stopped' } }, NOW)).toBe(false);
  });

  it('never restarts an update the app closed during', () => {
    const interrupted = { ...stale, lastAttempt: NOW - 24 * HOUR, lastError: { code: 'interrupted' as const, message: '' } };
    expect(shouldAutoRefresh(interrupted, NOW)).toBe(false);
  });
});
