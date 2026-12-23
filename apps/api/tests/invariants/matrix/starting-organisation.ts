import { adminOnly, entriesFor, type MatrixEntry, signedIn } from './types.js';

const ROUTE = '/starting-organisation/:eventId';
const entry = entriesFor(async (ctx) => {
  await ctx.organisations();
  return ctx.eventId;
});

export const STARTING_ORGANISATION_MATRIX: MatrixEntry[] = [
  entry(`GET ${ROUTE}`, signedIn(200), (eventId) => [eventId]),
  entry(
    `POST ${ROUTE}`,
    adminOnly(200),
    (eventId) => [eventId],
    () => ({}),
  ),
];
