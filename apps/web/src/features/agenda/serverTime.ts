import { createContext, use } from 'react';

interface ServerTime {
  /** The time on the server in its last answer. */
  now: string;
  /** When that answer arrived (`dataUpdatedAt`). */
  receivedAt: number;
}

/** For every clock on a page about an agenda, because the clock of a phone can be wrong. */
export const ServerTime = createContext<ServerTime | null>(null);

export function useServerTime(): ServerTime {
  const value = use(ServerTime);
  if (!value) throw new Error('useServerTime needs a ServerTime around it');
  return value;
}
