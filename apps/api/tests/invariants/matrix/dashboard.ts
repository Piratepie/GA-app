import {
  BADGE,
  COMMUNICATION,
  type DashboardFixtures,
  ENTRY,
  GOOGLE_CALENDAR,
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
const calendarEntry = (f: DashboardFixtures) => [f.entryId];
const googleCalendar = (f: DashboardFixtures) => [f.googleCalendarId];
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

  entry(
    'GET /calendar',
    signedIn(200),
    undefined,
    undefined,
    '?from=2026-01-01T00:00:00Z&to=2026-12-31T00:00:00Z',
  ),
  entry('GET /calendar/linked', signedIn(200), undefined, undefined, '?type=TOPIC&id=none'),
  entry('POST /calendar', managers(201), undefined, () => ENTRY),
  entry('GET /calendar/:id', signedIn(200), calendarEntry),
  entry('PUT /calendar/:id', managers(200), calendarEntry, () => ENTRY),
  entry('DELETE /calendar/:id', managers(204), calendarEntry),
  entry('GET /calendar/subscription', signedIn(200)),
  entry('POST /calendar/subscription', signedIn(200)),
  entry('DELETE /calendar/subscription', signedIn(204)),
  entry('GET /calendar/subscription/:file', everyone(404), () => ['unknown.ics']),
  entry('GET /calendar/google', managers(200)),
  // Tests cannot reach Google. Who gets this answer was allowed to try.
  entry('POST /calendar/google', managers(400), undefined, () => GOOGLE_CALENDAR),
  entry('POST /calendar/google/:id/refresh', managers(200), googleCalendar),
  entry('PUT /calendar/google/:id', managers(200), googleCalendar, () => ({ type: 'DEADLINE' })),
  entry('DELETE /calendar/google/:id', managers(204), googleCalendar),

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
  entry(
    'PUT /badges/:id/rule',
    adminOnly(200),
    () => ['LOVE_GIVER'],
    () => ({ isOn: true, goal: 20 }),
  ),
  entry('GET /users/me/badges', signedIn(200)),
  entry('GET /users/me/badge-progress', signedIn(200)),
  entry('GET /users/me/badges/:badgeId', signedIn(200), badge),
  entry('GET /users/:id/badges', adminOnly(200), () => ['delegate_nl']),
  entry('GET /users/:id/badges/:badgeId', adminOnly(200), earned),
  entry('POST /users/:id/badges/:badgeId', adminOnly(201), earned),
  entry('DELETE /users/:id/badges/:badgeId', adminOnly(204), earned),

  entry('GET /users', adminOnly(200), undefined, undefined, '?search=delegate'),
  entry('DELETE /users/:id', adminOnly(204), () => ['restricted_user']),
  entry('GET /users/me/data', signedIn(200)),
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
  entry(
    'GET /statistics/overview',
    adminOnly(200),
    undefined,
    undefined,
    '?since=2026-01-01T00:00:00Z&to=2026-01-02T00:00:00Z&granularity=DAILY',
  ),
  entry('POST /statistics/cleanup', adminOnly(200)),
  // Nothing is planned in the fixtures
  entry('POST /configurations/postpone-deletion', adminOnly(409)),
];
