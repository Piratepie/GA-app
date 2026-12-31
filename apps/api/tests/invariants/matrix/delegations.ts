import { votingDelegate } from '../../setup/delegations.js';
import type { DelegationsFixtures } from './delegations-fixtures.js';
import { adminOnly, entriesFor, type MatrixEntry, signedIn } from './types.js';

const entry = entriesFor((ctx) => ctx.delegations());
const registered = (f: DelegationsFixtures) => [f.registered.id];

export const DELEGATIONS_MATRIX: MatrixEntry[] = [
  entry('GET /delegations', signedIn(200)),
  entry('GET /delegations/people', adminOnly(200), () => [], undefined, '?search=nora'),
  entry('GET /delegations/:eventId/letter', adminOnly(200), (f) => [f.eventId]),
  entry(
    'PUT /delegations/:eventId/:organisationId',
    adminOnly(200),
    (f) => [f.eventId, f.organisationId],
    () => votingDelegate('delegate_nl'),
  ),
  // Everybody who may submit passes the policy. Then the service refuses, because the registration
  // is of another organisation.
  entry('POST /delegations/:id/signature', adminOnly(403), registered, () => ({
    statement: 'Text',
    isLegalRepresentative: true,
    name: 'Ada Admin',
  })),
  // Anybody can hold a proxy, so the service refuses who does not hold this one.
  entry('POST /delegations/:id/proxy-answer', signedIn(403), registered, () => ({
    answer: 'ACCEPTED',
  })),
  entry('POST /delegations/:id/review', adminOnly(200), registered, (f) => ({
    decision: 'CONFIRM',
    updatedAt: f.registered.updatedAt,
  })),
  entry('DELETE /delegations/:id', adminOnly(204), registered),
];
