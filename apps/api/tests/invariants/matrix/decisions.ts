import { PAST_DECISION } from '../../setup/decisions.js';
import type { DecisionsFixtures } from './decisions-fixtures.js';
import { adminOnly, entriesFor, type MatrixEntry, signedIn } from './types.js';

const entry = entriesFor((ctx) => ctx.decisions());
const past = (f: DecisionsFixtures) => [f.pastId];

export const DECISIONS_MATRIX: MatrixEntry[] = [
  entry('GET /decisions', signedIn(200)),
  entry(
    'POST /decisions',
    adminOnly(201),
    () => [],
    () => ({ ...PAST_DECISION, title: 'Something else' }),
  ),
  entry('GET /decisions/import/template', adminOnly(200)),
  {
    routeKey: 'POST /api/v1/decisions/import',
    expected: adminOnly(200),
    buildRequest: async () => {
      const form = new FormData();
      form.append('file', new File(['date,assembly,title\n2020-05-01,AGM,Fee\n'], 'old.csv'));
      return { method: 'POST', path: '/api/v1/decisions/import', body: form };
    },
  },
  entry('GET /decisions/:id', signedIn(200), past),
  entry('PUT /decisions/:id', adminOnly(200), past, () => PAST_DECISION),
  entry('DELETE /decisions/:id', adminOnly(204), past),
  entry(
    'PUT /decisions/:id/register',
    adminOnly(200),
    (f) => [f.voteId],
    () => ({ kind: 'ELECTION', isIncluded: false }),
  ),
];
