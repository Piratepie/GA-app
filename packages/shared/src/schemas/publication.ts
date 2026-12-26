import { z } from 'zod';

/**
 * When something becomes visible: a planned moment, or `'now'`. The API reads `'now'` as its own
 * time, because the clock of the person who publishes can be wrong.
 */
export const PublicationMomentSchema = z.union([
  z.iso.datetime({ offset: true }),
  z.literal('now').transform(() => new Date().toISOString()),
]);
