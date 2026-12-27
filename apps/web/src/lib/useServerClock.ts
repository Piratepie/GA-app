import { useEffect, useState } from 'react';

const TICK_MS = 500;

/**
 * The time on the server in milliseconds, which goes on by itself. Pass the time from its last
 * answer: the clock of a phone can be minutes off, so only the time since that answer is ours.
 * Also pass when the answer arrived (`dataUpdatedAt`), if the clock can appear later than that.
 */
export function useServerClock(serverNow: string, receivedAt?: number): number {
  const [now, setNow] = useState(() => Date.parse(serverNow) + ageOf(receivedAt));
  useEffect(() => {
    const atAnswer = Date.parse(serverNow);
    const answeredAt = performance.now() - ageOf(receivedAt);
    const update = () => setNow(atAnswer + performance.now() - answeredAt);
    update();
    const timer = setInterval(update, TICK_MS);
    return () => clearInterval(timer);
  }, [serverNow, receivedAt]);
  return now;
}

const ageOf = (receivedAt = Date.now()) => Date.now() - receivedAt;
