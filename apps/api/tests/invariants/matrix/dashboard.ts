import {
  BADGE,
  COMMUNICATION,
  type DashboardFixtures,
  DEADLINE,
  LEGAL,
  LINK,
} from './dashboard-fixtures.js';
import { adminOnly, entriesFor, everyone, type MatrixEntry, signedIn } from './types.js';

const entry = entriesFor((ctx) => ctx.dashboard());

const managers = (status: number): MatrixEntry['expected'] => ({
  ...adminOnly(status),
  dashMgr: [status],
});
const communication = (f: DashboardFixtures) => [f.communicationId];
const deadline = (f: DashboardFixtures) => [f.deadlineId];
const link = (f: DashboardFixtures) => [f.linkId];
const legal = (f: DashboardFixtures) => [f.legalId];
const badge = (f: DashboardFixtures) => [f.badgeId];
const earned = (f: DashboardFixtures) => ['delegate_nl', f.badgeId];

export const DASHBOARD_MATRIX: MatrixEntry[] = [
  entry('GET /communications', signedIn(200)),
  entry('POST /communications', managers(201), undefined, () => COMMUNICATION),
  entry('GET /communications/:id', signedIn(200), communication),
  entry('PUT /communications/:id', managers(200), communication, () => COMMUNICATION),
  entry('POST /communications/:id/archive', managers(200), communication),
  entry('POST /communications/:id/unarchive', managers(200), communication),
  entry('DELETE /communications/:id', managers(204), communication),

  entry('GET /deadlines', signedIn(200)),
  entry('POST /deadlines', managers(201), undefined, () => DEADLINE),
  entry('PUT /deadlines/:id', managers(200), deadline, () => DEADLINE),
  entry('DELETE /deadlines/:id', managers(204), deadline),

  entry('GET /useful-links', signedIn(200)),
  entry('POST /useful-links', managers(201), undefined, () => LINK),
  entry('PUT /useful-links/:id', managers(200), link, () => LINK),
  entry('POST /useful-links/:id/swap-sort', managers(200), link, (f) => ({
    otherLinkId: f.otherLinkId,
  })),
  entry('DELETE /useful-links/:id', managers(204), link),

  entry('GET /legal-documents', everyone(200)),
  entry('GET /legal-documents/:id', everyone(200), legal),
  entry('POST /legal-documents', adminOnly(201), undefined, () => LEGAL),
  entry('PUT /legal-documents/:id', adminOnly(200), legal, () => LEGAL),
  entry('POST /legal-documents/:id/swap-sort', adminOnly(200), legal, (f) => ({
    otherDocumentId: f.otherLegalId,
  })),
  entry('DELETE /legal-documents/:id', adminOnly(204), legal),

  entry('GET /badges', signedIn(200)),
  entry('POST /badges', adminOnly(201), undefined, () => BADGE),
  entry('PUT /badges/:id', adminOnly(200), badge, () => BADGE),
  entry('DELETE /badges/:id', adminOnly(204), badge),
  entry('GET /users/me/badges', signedIn(200)),
  entry('GET /users/me/badges/:badgeId', signedIn(200), badge),
  entry('GET /users/:id/badges', adminOnly(200), () => ['delegate_nl']),
  entry('GET /users/:id/badges/:badgeId', adminOnly(200), earned),
  entry('POST /users/:id/badges/:badgeId', adminOnly(201), earned),
  entry('DELETE /users/:id/badges/:badgeId', adminOnly(204), earned),

  entry('GET /users', adminOnly(200), undefined, undefined, '?search=delegate'),
  entry('DELETE /users/:id', adminOnly(204), () => ['restricted_user']),
  entry('PUT /users/me/preferences', signedIn(200), undefined, () => ({
    emailNotificationsEnabled: true,
  })),
  entry(
    'GET /statistics',
    adminOnly(200),
    undefined,
    undefined,
    '?entityType=TOPICS&since=2026-01-01T00:00:00Z&to=2026-01-02T00:00:00Z&granularity=DAILY',
  ),
  entry('POST /statistics/cleanup', adminOnly(200)),
];
