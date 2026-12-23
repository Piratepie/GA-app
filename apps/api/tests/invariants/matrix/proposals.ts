import { PROPOSAL } from '../../setup/proposals.js';
import type { ProposalsFixtures } from './proposals-fixtures.js';
import { adminOnly, entriesFor, type MatrixEntry, signedIn } from './types.js';

/** Not found for somebody who may submit, as long as it is somebody else's and not published. */
const ownOnly = { ...adminOnly(200), admin: [200, 404] };
const entry = entriesFor((ctx) => ctx.proposals());
const waiting = (f: ProposalsFixtures) => [f.waitingId];
const published = (f: ProposalsFixtures) => [f.publishedId];

export const PROPOSALS_MATRIX: MatrixEntry[] = [
  entry('GET /proposals', signedIn(200)),
  entry(
    'POST /proposals',
    adminOnly(201),
    () => [],
    ({ eventId }) => ({ ...PROPOSAL, eventId }),
  ),
  entry('GET /proposals/:id', signedIn(200), published),
  entry('PUT /proposals/:id', ownOnly, waiting, () => PROPOSAL),
  entry('DELETE /proposals/:id', adminOnly(204), waiting),
  entry('POST /proposals/:id/withdraw', ownOnly, waiting),
  entry('POST /proposals/:id/review', adminOnly(200), waiting, (f) => ({
    decision: 'PUBLISH',
    updatedAt: f.waitingUpdatedAt,
  })),
  entry('PUT /proposals/:id/decision', adminOnly(200), published, () => ({ outcome: 'ADOPTED' })),
];
