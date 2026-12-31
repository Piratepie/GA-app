import { type AgendaFixtures, AMENDMENT, ITEM } from './agenda-fixtures.js';
import { adminOnly, entriesFor, type MatrixEntry, signedIn } from './types.js';

const entry = entriesFor((ctx) => ctx.agenda());
const event = (f: AgendaFixtures) => [f.eventId];
const item = (f: AgendaFixtures) => [f.itemId];
const amendment = (f: AgendaFixtures) => [f.eventId, f.amendmentId];

const version = (f: AgendaFixtures) => [f.eventId, f.versionId];

/** With the item that is being discussed, because an import never takes that away. */
const upload = (path: string): MatrixEntry => ({
  routeKey: `POST /api/v1/agenda/:eventId${path}`,
  expected: adminOnly(200),
  buildRequest: async (ctx) => {
    const { eventId } = await ctx.agenda();
    const form = new FormData();
    form.append('file', new File([`Item\n${ITEM.title}\nBudget`], 'a.csv'));
    return { method: 'POST', path: `/api/v1/agenda/${eventId}${path}`, body: form };
  },
});

export const AGENDA_MATRIX: MatrixEntry[] = [
  entry('GET /agenda', signedIn(200)),
  entry('PUT /agenda/items/:id', adminOnly(200), item, () => ({ ...ITEM, previous: ITEM })),
  entry('GET /agenda/items/:id/context', signedIn(200), item),
  entry('PUT /agenda/items/:id/context', adminOnly(200), item, () => ({
    content: '<p>Hi</p>',
    previous: '',
  })),
  // One that was discussed stays
  entry('DELETE /agenda/items/:id', adminOnly(409), item),
  entry('PUT /agenda/items/:id/done', adminOnly(200), item, () => ({ isDone: true })),
  entry('GET /agenda/:eventId/export', signedIn(200), event),
  entry('POST /agenda/:eventId/versions/:id/restore', adminOnly(200), version),
  upload('/import/preview'),
  upload('/import'),
  entry('GET /agenda/:eventId/changes', signedIn(200), event),
  entry('PUT /agenda/:eventId', adminOnly(200), event, () => ({ streamUrl: null })),
  // One that was published stays
  entry('DELETE /agenda/:eventId', adminOnly(409), event),
  entry('POST /agenda/:eventId/publications', adminOnly(200), event, () => ({ stage: 'FINAL' })),
  entry('POST /agenda/:eventId/items', adminOnly(200), event, () => ITEM),
  entry('PUT /agenda/:eventId/order', adminOnly(200), event, (f) => ({
    itemIds: [f.itemId],
    previous: [f.itemId],
  })),
  entry('PUT /agenda/:eventId/current', adminOnly(200), event, () => ({ itemId: null })),
  entry('GET /minutes/:eventId', adminOnly(200), event),
  entry('GET /agenda/:eventId/amendments', signedIn(200), event),
  entry('POST /agenda/:eventId/amendments', adminOnly(200), event, () => AMENDMENT),
  entry('PUT /agenda/:eventId/amendments/:id', adminOnly(200), amendment, () => ({
    status: 'ACCEPTED',
    previousAnsweredAt: null,
  })),
  entry('DELETE /agenda/:eventId/amendments/:id', adminOnly(200), amendment),
];
