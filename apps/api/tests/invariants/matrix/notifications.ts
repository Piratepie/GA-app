import type { ProposalsFixtures } from './proposals-fixtures.js';
import { entriesFor, type MatrixEntry, signedIn } from './types.js';

const entry = entriesFor((ctx) => ctx.proposals());
const published = (f: ProposalsFixtures) => ['proposal', f.publishedId];

export const NOTIFICATIONS_MATRIX: MatrixEntry[] = [
  entry('GET /notifications', signedIn(200)),
  entry(
    'POST /notifications/read',
    signedIn(200),
    () => [],
    () => ({}),
  ),
  entry('GET /notifications/settings', signedIn(200)),
  entry(
    'PUT /notifications/settings',
    signedIn(200),
    () => [],
    () => ({ muted: ['topics'] }),
  ),
  entry('GET /notifications/follows/:type/:id', signedIn(200), published),
  entry('PUT /notifications/follows/:type/:id', signedIn(200), published),
  entry('DELETE /notifications/follows/:type/:id', signedIn(200), published),
];
