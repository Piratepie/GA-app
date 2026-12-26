import { choicesFor, inMinutes, seatOf } from '../../setup/voting.js';
import { adminOnly, everyone, jsonRequest, type MatrixEntry, signedIn } from './types.js';
import type { VotingFixtures } from './voting-fixtures.js';

const BASE = '/api/v1/voting-sessions';

/** One entry for a route under /voting-sessions/:id, called on the given fixture session. */
function onSession(
  route: `${'GET' | 'POST' | 'PUT' | 'DELETE'} ${string}`,
  fixture: Exclude<keyof VotingFixtures, 'guestCode' | 'checkInCode'>,
  expected: MatrixEntry['expected'],
  body?: (voting: VotingFixtures) => unknown,
): MatrixEntry {
  const [method = '', path = ''] = route.split(' ');
  return {
    routeKey: `${method} ${BASE}/:id${path}`,
    expected,
    buildRequest: async (ctx) => {
      const voting = await ctx.voting();
      const session = voting[fixture];
      const seat = path.endsWith('/guest-code') ? 'GUEST' : 'NL';
      const url = `${BASE}/${session.id}${path.replace(':ticketId', seatOf(session, seat))}`;
      return body ? jsonRequest(method, url, body(voting)) : { method, path: url };
    },
  };
}

/** Only the holder of the seat may do this; being an administrator does not help. */
const seatHolderOnly = { ...signedIn(403), member: [200] };

export const VOTING_MATRIX: MatrixEntry[] = [
  {
    routeKey: `GET ${BASE}`,
    buildRequest: async () => ({ method: 'GET', path: BASE }),
    expected: signedIn(200),
  },
  {
    routeKey: `GET ${BASE}/my-pending`,
    buildRequest: async () => ({ method: 'GET', path: `${BASE}/my-pending` }),
    expected: signedIn(200),
  },
  {
    routeKey: `POST ${BASE}`,
    buildRequest: async () =>
      jsonRequest('POST', BASE, { name: 'New session', type: 'FORM_SECRET' }),
    expected: adminOnly(201),
  },
  onSession('GET ', 'ready', signedIn(200)),
  onSession('PUT ', 'ready', adminOnly(200), () => ({ name: 'Renamed' })),
  onSession('DELETE ', 'ready', adminOnly(204)),
  onSession('POST /archive', 'ready', adminOnly(200)),
  onSession('POST /unarchive', 'ready', adminOnly(200)),
  onSession('POST /duplicate', 'ready', adminOnly(201)),
  onSession('PUT /ballots', 'ready', adminOnly(200), () => ({
    ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['A', 'B'] }],
  })),
  onSession('GET /voters', 'ready', adminOnly(200)),
  onSession('POST /voters', 'ready', adminOnly(201), () => ({
    voters: [{ voterIdentifier: 'IT', label: 'ESN Italy' }],
  })),
  onSession('GET /voters/template', 'ready', adminOnly(200)),
  onSession('GET /voters/export', 'ready', adminOnly(200)),
  {
    routeKey: `POST ${BASE}/:id/voters/import`,
    expected: adminOnly(201),
    buildRequest: async (ctx) => {
      const form = new FormData();
      form.append('file', new File(['voterIdentifier,label\nIT,ESN Italy\n'], 'roll.csv'));
      const { ready } = await ctx.voting();
      return { method: 'POST', path: `${BASE}/${ready.id}/voters/import`, body: form };
    },
  },
  {
    routeKey: `POST ${BASE}/:id/voters/import-from-session`,
    expected: adminOnly(201),
    buildRequest: async (ctx) => {
      const { ready, other } = await ctx.voting();
      return jsonRequest('POST', `${BASE}/${ready.id}/voters/import-from-session`, {
        sourceSessionId: other.id,
      });
    },
  },
  // The session has no event, which is only checked after the permission.
  onSession('POST /voters/from-weights', 'ready', adminOnly(400)),
  onSession('DELETE /voters/:ticketId', 'ready', adminOnly(200)),
  onSession('GET /holder-candidates', 'ready', adminOnly(200)),
  onSession('PUT /plan', 'ready', adminOnly(200), () => ({
    startsAt: inMinutes(10),
    endsAt: inMinutes(30),
  })),
  onSession('DELETE /plan', 'ready', adminOnly(200)),
  onSession('POST /start', 'ready', adminOnly(200), () => ({ endsAt: inMinutes(30) })),
  onSession('POST /extend', 'open', adminOnly(200), () => ({ endsAt: inMinutes(60) })),
  onSession('POST /stop', 'open', adminOnly(200)),
  onSession('POST /check-early-end', 'open', adminOnly(200)),
  onSession('POST /vote', 'open', seatHolderOnly, ({ open }) => ({
    ticketId: seatOf(open, 'NL'),
    idempotencyKey: 'matrix',
    choices: choicesFor(open, 0),
  })),
  onSession('POST /tickets/:ticketId/reassign', 'open', adminOnly(200), () => ({
    newHolderUserId: 'delegate_it',
  })),
  onSession('GET /registered-voters', 'open', adminOnly(200)),
  onSession('POST /registered-voters', 'open', adminOnly(200)),
  onSession('GET /tickets/:ticketId/history', 'open', adminOnly(200)),
  onSession('POST /tickets/:ticketId/guest-code', 'open', adminOnly(201), () => ({})),
  onSession('GET /quorum', 'open', adminOnly(200)),
  onSession('GET /results', 'published', signedIn(200)),
  onSession('GET /results/export', 'published', signedIn(200)),
  onSession('POST /publish-results', 'ended', adminOnly(200)),
  onSession('POST /immediate-results', 'immediate', adminOnly(200), () => ({ ballotCounts: [] })),
  onSession('GET /roll-call/qr-token', 'rollCall', adminOnly(200)),
  onSession(
    'POST /roll-call/check-in',
    'rollCall',
    seatHolderOnly,
    ({ checkInCode }) => checkInCode,
  ),
  onSession('PUT /tickets/:ticketId/presence', 'rollCall', adminOnly(200), () => ({
    present: true,
  })),
  onSession('POST /roll-call/results', 'rollCall', adminOnly(200), () => ({ publish: true })),
  {
    routeKey: 'GET /api/v1/vote/guest/:sessionId',
    // The one-time code is the only credential, so a session cookie changes nothing.
    expected: everyone(200),
    buildRequest: async (ctx) => {
      const { open, guestCode } = await ctx.voting();
      return {
        method: 'GET',
        path: `/api/v1/vote/guest/${open.id}`,
        headers: { 'X-Guest-Code': guestCode },
      };
    },
  },
  {
    routeKey: 'POST /api/v1/vote/guest/:sessionId',
    expected: everyone(200),
    buildRequest: async (ctx) => {
      const { open, guestCode } = await ctx.voting();
      return jsonRequest('POST', `/api/v1/vote/guest/${open.id}`, {
        code: guestCode,
        idempotencyKey: 'matrix-guest',
        choices: choicesFor(open, 0),
      });
    },
  },
];
