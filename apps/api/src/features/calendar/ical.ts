import path from 'node:path';
import { Worker } from 'node:worker_threads';

export interface IcalInput {
  text: string;
  from: Date;
  to: Date;
}

export interface IcalEvent {
  /** The same each time for the same event, or for the same time of a repeating event. */
  key: string;
  name: string;
  location: string;
  description: string;
  startsAt: Date;
  endsAt: Date | null;
  isAllDay: boolean;
}

const TIMEOUT_MS = 20_000;
const WORKER = new URL(`./ical-worker${path.extname(import.meta.url)}`, import.meta.url);

/**
 * The events of an iCal file in a period, with every time of a repeating event. It runs in a thread
 * of its own, so that a large calendar does not make a vote wait. Some rules for repeating events
 * never end, and only a thread can be stopped then.
 */
export function readIcal(input: IcalInput, timeoutMs = TIMEOUT_MS): Promise<IcalEvent[]> {
  const worker = new Worker(WORKER, {
    workerData: input,
    resourceLimits: { maxOldGenerationSizeMb: 256 },
  });
  const result = new Promise<IcalEvent[]>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Reading the calendar took too long')),
      timeoutMs,
    );
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', () => {
      clearTimeout(timer);
      reject(new Error('Reading the calendar stopped early'));
    });
  });
  return result.finally(() => worker.terminate());
}
