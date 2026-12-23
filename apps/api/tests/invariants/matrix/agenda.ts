import { type AgendaFixtures, ITEM } from './agenda-fixtures.js';
import { adminOnly, entriesFor, type MatrixEntry, signedIn } from './types.js';

const entry = entriesFor((ctx) => ctx.agenda());
const event = (f: AgendaFixtures) => [f.eventId];
const item = (f: AgendaFixtures) => [f.itemId];
const waiting = (f: AgendaFixtures) => [f.eventId, f.waitingId];

export const AGENDA_MATRIX: MatrixEntry[] = [
  entry('GET /agenda', signedIn(200)),
  entry('PUT /agenda/items/:id', adminOnly(200), item, () => ITEM),
  entry('DELETE /agenda/items/:id', adminOnly(200), item),
  entry('PUT /agenda/:eventId', adminOnly(200), event, () => ({ isListOpen: false })),
  entry('POST /agenda/:eventId/items', adminOnly(200), event, () => ITEM),
  entry('PUT /agenda/:eventId/order', adminOnly(200), event, (f) => ({ itemIds: [f.itemId] })),
  entry('PUT /agenda/:eventId/current', adminOnly(200), event, () => ({ itemId: null })),
  entry('POST /agenda/:eventId/speakers', { ...signedIn(200), banned: [403] }, event, () => ({
    type: 'SPEAK',
  })),
  entry('POST /agenda/:eventId/speakers/finish', adminOnly(200), event),
  entry('POST /agenda/:eventId/speakers/:id/call', adminOnly(200), waiting),
  entry('GET /minutes/:eventId', adminOnly(200), event),
  // Members can only take back their own request
  entry('DELETE /agenda/:eventId/speakers/:id', adminOnly(200), waiting),
];
