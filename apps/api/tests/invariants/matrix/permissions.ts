import type { Permission } from '@ga-app/shared';
import { adminOnly, jsonRequest, type MatrixEntry, signedIn } from './types.js';

const ROLES = '/api/v1/permission-roles';
const ROLE = { name: 'New role', permissions: ['topics.manage'] };

export const ROLES_MATRIX: MatrixEntry[] = [
  {
    routeKey: `GET ${ROLES}`,
    expected: adminOnly(200),
    buildRequest: async () => ({ method: 'GET', path: ROLES }),
  },
  {
    routeKey: `GET ${ROLES}/voting`,
    expected: signedIn(200),
    buildRequest: async () => ({ method: 'GET', path: `${ROLES}/voting` }),
  },
  {
    routeKey: `POST ${ROLES}`,
    expected: adminOnly(201),
    buildRequest: async () => jsonRequest('POST', ROLES, ROLE),
  },
  {
    routeKey: `PUT ${ROLES}/:id`,
    expected: adminOnly(200),
    buildRequest: async () =>
      jsonRequest('PUT', `${ROLES}/role-check-in`, {
        name: 'Check-in helper',
        permissions: ['voting.checkin'],
      }),
  },
  {
    routeKey: `DELETE ${ROLES}/:id`,
    expected: adminOnly(404),
    buildRequest: async () => ({ method: 'DELETE', path: `${ROLES}/no-such-role` }),
  },
];

const REHEARSAL = '/api/v1/rehearsal';

export const REHEARSAL_MATRIX: MatrixEntry[] = (
  [
    ['GET', 200],
    ['POST', 200],
    ['DELETE', 204],
  ] as const
).map(([method, status]) => ({
  routeKey: `${method} ${REHEARSAL}`,
  expected: adminOnly(status),
  buildRequest: async () => ({ method, path: REHEARSAL }),
}));

/** Reading the log. There is nothing to change it with. */
export const ACTIVITY_MATRIX: MatrixEntry[] = ['', '/check', '/export'].map((path) => ({
  routeKey: `GET /api/v1/activity${path}`,
  expected: adminOnly(200),
  buildRequest: async () => ({ method: 'GET', path: `/api/v1/activity${path}` }),
}));

const SESSION = '/voting-sessions/:id';
const QUESTION = '/topics/:id/questions/:questionId';
const MESSAGE = '/topics/:id/messages/:messageId';

const PROPOSE_AMENDMENT = 'POST /agenda/:eventId/amendments';
const PROPOSE_MOTIONS = [
  'POST /agenda/:eventId/motions',
  'PUT /agenda/:eventId/motions/:id/objection',
  'DELETE /agenda/:eventId/motions/:id/objection',
  PROPOSE_AMENDMENT,
];

/** Reading the voter list and the history of a seat comes with every permission in a vote. */
const ANY_IN_SESSION = [
  `GET ${SESSION}/quorum`,
  `GET ${SESSION}/voters`,
  // Not the download: that has IP addresses too
  `GET ${SESSION}/tickets/:ticketId/history`,
];
const VOTER_EXPORT = `GET ${SESSION}/voters/export`;

/**
 * What each permission opens for somebody who has nothing else. A route that is missing here can
 * be used by administrators only. The test fails when a permission opens more, or less.
 */
export const PERMISSION_ROUTES: Record<Permission, string[]> = {
  'agenda.manage': [
    'PUT /agenda/items/:id',
    'PUT /agenda/items/:id/context',
    'DELETE /agenda/items/:id',
    'PUT /agenda/:eventId',
    'POST /agenda/:eventId/publications',
    'POST /agenda/:eventId/items',
    'PUT /agenda/:eventId/order',
    'PUT /agenda/:eventId/current',
    'POST /agenda/:eventId/speakers/finish',
    'POST /agenda/:eventId/speakers/:id/call',
    'DELETE /agenda/:eventId/speakers/:id',
    'POST /agenda/:eventId/speakers/:id/covered',
    'POST /agenda/:eventId/speakers/:id/reject',
    'GET /minutes/:eventId',
    'PUT /agenda/:eventId/motions/:id',
    'PUT /agenda/:eventId/amendments/:id',
    ...PROPOSE_MOTIONS,
    'POST /starting-organisation/:eventId',
  ],
  'agenda.propose': PROPOSE_MOTIONS,
  'proposals.submit': ['POST /proposals', 'PUT /proposals/:id', 'POST /proposals/:id/withdraw'],
  'proposals.manage': [
    'POST /proposals',
    'DELETE /proposals/:id',
    'POST /proposals/:id/withdraw',
    'POST /proposals/:id/review',
    'PUT /proposals/:id/decision',
  ],
  'decisions.manage': [
    'POST /decisions',
    'POST /decisions/import',
    'GET /decisions/import/template',
    'PUT /decisions/:id',
    'DELETE /decisions/:id',
    'PUT /decisions/:id/register',
  ],
  'topics.manage': [
    'POST /media/images',
    'POST /topics',
    'PUT /topics/:id',
    'DELETE /topics/:id',
    'POST /topics/:id/open',
    'POST /topics/:id/close',
    'POST /topics/:id/archive',
    'POST /topics/:id/unarchive',
    'POST /topics/:id/duplicate',
    'GET /topics/:id/export',
    'POST /topics/:id/related/:otherId',
    'DELETE /topics/:id/related/:otherId',
  ],
  'topics.answer': [`POST ${QUESTION}/answers`],
  'topics.moderate': [
    `PUT ${QUESTION}`,
    `DELETE ${QUESTION}`,
    `PUT ${QUESTION}/answers/:answerId`,
    `DELETE ${QUESTION}/answers/:answerId`,
    `DELETE ${MESSAGE}`,
    `POST ${MESSAGE}/mark-complete`,
    `POST ${MESSAGE}/undo-complete`,
    `POST ${MESSAGE}/delete-and-ban`,
    'GET /topics/:id/reports',
    'POST /topics/:id/reports/dismiss',
    'POST /topics/:id/reports/:reportId/confirm',
  ],
  'organisations.manage': [
    'GET /national-organisations/export',
    'POST /national-organisations',
    'POST /national-organisations/import',
    'PUT /national-organisations/values',
    'PUT /national-organisations/:id',
    'DELETE /national-organisations/:id',
    'PUT /voting-weights/:eventId',
    'DELETE /voting-weights/:eventId',
  ],
  'voting.view': [...ANY_IN_SESSION, VOTER_EXPORT],
  'voting.create': ['POST /voting-sessions'],
  'voting.setup': [
    ...ANY_IN_SESSION,
    VOTER_EXPORT,
    `PUT ${SESSION}`,
    `POST ${SESSION}/archive`,
    `POST ${SESSION}/unarchive`,
    `POST ${SESSION}/duplicate`,
    `PUT ${SESSION}/ballots`,
    `POST ${SESSION}/voters`,
    `GET ${SESSION}/voters/template`,
    `POST ${SESSION}/voters/import`,
    `POST ${SESSION}/voters/import-from-session`,
    `POST ${SESSION}/voters/from-weights`,
    `DELETE ${SESSION}/voters/:ticketId`,
    `GET ${SESSION}/holder-candidates`,
  ],
  'voting.run': [
    ...ANY_IN_SESSION,
    `PUT ${SESSION}/plan`,
    `DELETE ${SESSION}/plan`,
    `POST ${SESSION}/start`,
    `POST ${SESSION}/extend`,
    `POST ${SESSION}/stop`,
    `POST ${SESSION}/check-early-end`,
    `POST ${SESSION}/immediate-results`,
    'POST /starting-organisation/:eventId',
  ],
  'voting.checkin': [
    ...ANY_IN_SESSION,
    `GET ${SESSION}/roll-call/qr-token`,
    `PUT ${SESSION}/tickets/:ticketId/presence`,
  ],
  'voting.seats': [
    ...ANY_IN_SESSION,
    `GET ${SESSION}/holder-candidates`,
    `POST ${SESSION}/tickets/:ticketId/reassign`,
    `POST ${SESSION}/tickets/:ticketId/guest-code`,
    `GET ${SESSION}/registered-voters`,
    `POST ${SESSION}/registered-voters`,
  ],
  'voting.publish': [
    ...ANY_IN_SESSION,
    `POST ${SESSION}/publish-results`,
    `POST ${SESSION}/roll-call/results`,
  ],
  'voting.delete': [...ANY_IN_SESSION, VOTER_EXPORT, `DELETE ${SESSION}`],
  'delegations.submit': [
    'GET /delegations/people',
    'PUT /delegations/:eventId/:organisationId',
    PROPOSE_AMENDMENT,
  ],
  'delegations.manage': [
    PROPOSE_AMENDMENT,
    'GET /delegations/people',
    'PUT /delegations/:eventId/:organisationId',
    'POST /delegations/:id/review',
    'DELETE /delegations/:id',
  ],
  'opportunities.create': ['POST /opportunities'],
  'opportunities.manage': [
    'GET /media/attachments/:id',
    'POST /opportunities',
    'PUT /opportunities/:id',
    'DELETE /opportunities/:id',
    'POST /opportunities/:id/open',
    'POST /opportunities/:id/close',
    'POST /opportunities/:id/archive',
    'POST /opportunities/:id/unarchive',
    'POST /opportunities/:id/duplicate',
    'GET /opportunities/:id/applications/export',
    'POST /opportunities/:id/applications/:applicationId/approve',
    'POST /opportunities/:id/applications/:applicationId/reject',
  ],
  'dashboard.manage': [
    'POST /media/images',
    'POST /communications',
    'PUT /communications/:id',
    'POST /communications/:id/archive',
    'POST /communications/:id/unarchive',
    'DELETE /communications/:id',
    'POST /calendar',
    'PUT /calendar/:id',
    'DELETE /calendar/:id',
    'GET /calendar/google',
    'POST /calendar/google',
    'POST /calendar/google/:id/refresh',
    'PUT /calendar/google/:id',
    'DELETE /calendar/google/:id',
    'POST /useful-links',
    'PUT /useful-links/:id',
    'POST /useful-links/:id/swap-sort',
    'DELETE /useful-links/:id',
  ],
  'news.manage': [
    'POST /media/images',
    'POST /communications',
    'PUT /communications/:id',
    'POST /communications/:id/archive',
    'POST /communications/:id/unarchive',
    'DELETE /communications/:id',
  ],
  'calendar.manage': [
    'POST /media/images',
    'POST /calendar',
    'PUT /calendar/:id',
    'DELETE /calendar/:id',
    'GET /calendar/google',
    'POST /calendar/google',
    'POST /calendar/google/:id/refresh',
    'PUT /calendar/google/:id',
    'DELETE /calendar/google/:id',
  ],
  'categories.manage': ['/categories', '/events'].flatMap((path) => [
    `POST ${path}`,
    `PUT ${path}/:id`,
    `DELETE ${path}/:id`,
    `POST ${path}/:id/archive`,
    `POST ${path}/:id/unarchive`,
  ]),
  'emails.manage': [
    'GET /configurations/email-templates',
    'GET /configurations/email-templates/:key/:locale',
    'PUT /configurations/email-templates/:key/:locale',
    'POST /configurations/email-templates/:key/:locale/reset',
    'GET /configurations/email-templates/:key/:locale/preview',
    'POST /configurations/email-templates/:key/:locale/test',
  ],
  'badges.manage': [
    'POST /media/images',
    'POST /badges',
    'PUT /badges/:id',
    'PUT /badges/:id/rule',
    'DELETE /badges/:id',
    'GET /users',
    'GET /users/:id/badges',
    'GET /users/:id/badges/:badgeId',
    'POST /users/:id/badges/:badgeId',
    'DELETE /users/:id/badges/:badgeId',
  ],
  'statistics.view': ['GET /statistics', 'GET /statistics/overview'],
  'activity.view': ['GET /activity', 'GET /activity/check', 'GET /activity/export'],
  'rehearsal.join': ['GET /rehearsal'],
  'rehearsal.manage': ['GET /rehearsal', 'POST /rehearsal', 'DELETE /rehearsal'],
};
