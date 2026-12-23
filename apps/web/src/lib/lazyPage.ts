import { type ComponentType, lazy } from 'react';

const RETRY_DELAYS_MS = [500, 1_000, 2_000, 4_000];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tries again a few times, because the network at a venue drops now and then. */
export async function loadWithRetry<T>(
  load: () => Promise<T>,
  delays: readonly number[] = RETRY_DELAYS_MS,
): Promise<T> {
  for (const delay of delays) {
    try {
      return await load();
    } catch {
      await wait(delay);
    }
  }
  return load();
}

/** A page that is downloaded when it is first opened. */
export function lazyPage<TName extends string>(
  load: () => Promise<Record<TName, ComponentType>>,
  name: TName,
) {
  return lazy(async () => ({ default: (await loadWithRetry(load))[name] }));
}
