import type { ProposalsFixtures } from './proposals-fixtures.js';
import { entriesFor, type MatrixEntry, signedIn } from './types.js';

const entry = entriesFor((ctx) => ctx.proposals());
const published = (f: ProposalsFixtures) => ['proposal', f.publishedId];

const DEVICE = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/matrix',
  keys: { p256dh: `B${'A'.repeat(86)}`, auth: 'A'.repeat(22) },
};
const device = () => DEVICE;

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
  entry('GET /notifications/push', signedIn(200)),
  entry('PUT /notifications/push', signedIn(200), () => [], device),
  entry('POST /notifications/push/check', signedIn(200), () => [], device),
  entry('POST /notifications/push/remove', signedIn(200), () => [], device),
];
