import { type AgendaFixtures, AMENDMENT, ITEM } from './agenda-fixtures.js';
import { adminOnly, entriesFor, type MatrixEntry, signedIn } from './types.js';

const entry = entriesFor((ctx) => ctx.agenda());
const event = (f: AgendaFixtures) => [f.eventId];
const item = (f: AgendaFixtures) => [f.itemId];
const motion = (f: AgendaFixtures) => [f.eventId, f.motionId];
const amendment = (f: AgendaFixtures) => [f.eventId, f.amendmentId];
const waiting = (f: AgendaFixtures) => [f.eventId, f.waitingId];
const question = (f: AgendaFixtures) => [f.eventId, f.questionId];

export const AGENDA_MATRIX: MatrixEntry[] = [
  entry('GET /agenda', signedIn(200)),
  entry('PUT /agenda/items/:id', adminOnly(200), item, () => ITEM),
  entry('GET /agenda/items/:id/context', signedIn(200), item),
  // Also whoever submitted the proposal of the item, who is not one of the actors
  entry('PUT /agenda/items/:id/context', adminOnly(200), item, () => ({
    content: '<p>Hi</p>',
    previous: '',
  })),
  entry('DELETE /agenda/items/:id', adminOnly(200), item),
  entry('GET /agenda/:eventId/changes', signedIn(200), event),
  entry('PUT /agenda/:eventId', adminOnly(200), event, () => ({ isListOpen: false })),
  entry('POST /agenda/:eventId/publications', adminOnly(200), event, () => ({ stage: 'FINAL' })),
  entry('POST /agenda/:eventId/items', adminOnly(200), event, () => ITEM),
  entry('PUT /agenda/:eventId/order', adminOnly(200), event, (f) => ({ itemIds: [f.itemId] })),
  entry('PUT /agenda/:eventId/current', adminOnly(200), event, () => ({ itemId: null })),
  entry('POST /agenda/:eventId/speakers', { ...signedIn(200), banned: [403] }, event, () => ({
    kind: 'QUESTION',
    title: 'A question',
  })),
  entry('POST /agenda/:eventId/speakers/finish', adminOnly(200), event),
  entry('POST /agenda/:eventId/speakers/:id/call', adminOnly(200), waiting),
  entry('GET /minutes/:eventId', adminOnly(200), event),
  // Members can only take back their own request
  entry('DELETE /agenda/:eventId/speakers/:id', adminOnly(200), waiting),
  // Also whoever asked the question, who is not one of the actors
  entry('POST /agenda/:eventId/speakers/:id/covered', adminOnly(200), question, () => ({
    coveredBy: 'The presenter',
  })),
  entry('POST /agenda/:eventId/speakers/:id/reject', adminOnly(200), question, () => ({
    reason: 'Not about this item',
  })),
  entry('POST /agenda/:eventId/motions', adminOnly(200), event, () => ({ kind: 'SECRET_VOTE' })),
  entry('PUT /agenda/:eventId/motions/:id', adminOnly(200), motion, () => ({ status: 'VOTING' })),
  entry('PUT /agenda/:eventId/motions/:id/objection', adminOnly(200), motion),
  entry('DELETE /agenda/:eventId/motions/:id/objection', adminOnly(200), motion),
  entry('GET /agenda/:eventId/amendments', signedIn(200), event),
  entry('POST /agenda/:eventId/amendments', adminOnly(200), event, () => AMENDMENT),
  entry('PUT /agenda/:eventId/amendments/:id', adminOnly(200), amendment, () => ({
    status: 'ACCEPTED',
    previousAnsweredAt: null,
  })),
  entry('DELETE /agenda/:eventId/amendments/:id', adminOnly(200), amendment),
  // Only whoever made a proposal can withdraw it, not even the chair
  entry('DELETE /agenda/:eventId/motions/:id', adminOnly(403), motion),
];
