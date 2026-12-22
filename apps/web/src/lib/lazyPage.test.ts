import { describe, expect, it, vi } from 'vitest';
import { loadWithRetry } from './lazyPage';

describe('loadWithRetry', () => {
  it('keeps trying after a network failure', async () => {
    const load = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue('page');
    await expect(loadWithRetry(load, [0, 0])).resolves.toBe('page');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('gives up with the last error', async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(loadWithRetry(load, [0, 0])).rejects.toThrow('Failed to fetch');
    expect(load).toHaveBeenCalledTimes(3);
  });
});
