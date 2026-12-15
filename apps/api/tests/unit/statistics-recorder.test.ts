import { describe, expect, it } from 'vitest';
import {
  computeHourBucket,
  computeStatsExpiresAt,
  computeUserHash,
} from '../../src/core/statistics/recorder.js';

describe('StatisticsRecorder HMAC & time bucket helpers', () => {
  it('computes deterministic case-insensitive 64-hex HMAC-SHA256 hashes', () => {
    const secret = 'test-hmac-secret-key-0123456789abcdef';
    const h1 = computeUserHash('Alice.ESN', secret);
    const h2 = computeUserHash('alice.esn', secret);
    const h3 = computeUserHash('bob.esn', secret);

    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it('formats YYYY-MM-DDTHH hour buckets and computes 3y1m expiry', () => {
    const sample = new Date('2026-04-15T14:37:22.000Z');
    expect(computeHourBucket(sample)).toBe('2026-04-15T14');

    const expires = computeStatsExpiresAt(sample);
    expect(expires.getUTCFullYear()).toBe(2029);
    expect(expires.getUTCMonth()).toBe(4); // May (0-indexed 4 = April + 1 month)
  });
});
