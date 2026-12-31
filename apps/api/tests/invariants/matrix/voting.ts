import { choicesFor, inMinutes, seatOf } from '../../setup/voting.js';
import { adminOnly, everyone, jsonRequest, type MatrixEntry, signedIn } from './types.js';
import type { VotingFixtures } from './voting-fixtures.js';

const BASE = '/api/v1/voting-sessions';
const LISTS = '/api/v1/seat-lists';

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

/** The same for a route under /seat-lists/:listId, called on the list of the prepared vote. */
function onList(
  route: `${'GET' | 'POST' | 'PUT' | 'DELETE'} ${string}`,
  expected: MatrixEntry['expected'],
  body?: (voting: VotingFixtures) => unknown,
): MatrixEntry {
  const [method = '', path = ''] = route.split(' ');
  return {
    routeKey: `${method} ${LISTS}/:listId${path}`,
    expected,
    buildRequest: async (ctx) => {
      const voting = await ctx.voting();
      const url = `${LISTS}/${voting.ready.id}${path.replace(':seatId', seatOf(voting.ready, 'NL'))}`;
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
  onList('GET ', adminOnly(200)),
  onList('POST /seats', adminOnly(201), () => ({
    voters: [{ voterIdentifier: 'IT', label: 'ESN Italy' }],
  })),
  onSession('GET /voters/export', 'ready', adminOnly(200)),
  {
    routeKey: `GET ${LISTS}/template`,
    expected: adminOnly(200),
    buildRequest: async () => ({ method: 'GET', path: `${LISTS}/template` }),
  },
  {
    routeKey: `GET ${LISTS}/holder-candidates`,
    expected: adminOnly(200),
    buildRequest: async () => ({ method: 'GET', path: `${LISTS}/holder-candidates` }),
  },
  onList('GET /export', adminOnly(200)),
  {
    routeKey: `POST ${LISTS}/:listId/import`,
    expected: adminOnly(201),
    buildRequest: async (ctx) => {
      const form = new FormData();
      form.append('file', new File(['voterIdentifier,label\nIT,ESN Italy\n'], 'roll.csv'));
      const { ready } = await ctx.voting();
      return { method: 'POST', path: `${LISTS}/${ready.id}/import`, body: form };
    },
  },
  onList('POST /copy', adminOnly(201), ({ other }) => ({ fromListId: other.id })),
  // The session has no event, which is only checked after the permission.
  onList('POST /from-organisations', adminOnly(400)),
  onList('DELETE /seats/:seatId', adminOnly(200)),
  onList('PUT /seats/:seatId/holder', adminOnly(200), () => ({ newHolderUserId: 'delegate_it' })),
  onList('GET /seats/:seatId/history', adminOnly(200)),
  onList('GET /registered-voters', adminOnly(200)),
  onList('POST /registered-voters', adminOnly(200)),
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
