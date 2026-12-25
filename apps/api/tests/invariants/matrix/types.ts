import type { AgendaFixtures } from './agenda-fixtures.js';
import type { DashboardFixtures } from './dashboard-fixtures.js';
import type { DecisionsFixtures } from './decisions-fixtures.js';
import type { DelegationsFixtures } from './delegations-fixtures.js';
import type { OrganisationsFixtures } from './national-organisations-fixtures.js';
import type { ProposalsFixtures } from './proposals-fixtures.js';
import type { TopicsFixtures } from './topics-fixtures.js';
import type { VotingFixtures } from './voting-fixtures.js';

export type ActorKey = 'anon' | 'member' | 'banned' | 'dashMgr' | 'oppMgr' | 'admin';

export interface MatrixRequest {
  method: string;
  path: string;
  body?: string | FormData;
  headers?: Record<string, string>;
}

export interface FixtureIds {
  categoryId: string;
  eventId: string;
  pngBuffer: Buffer;
  /** Created on first use, because most routes do not need them. */
  imageId: () => Promise<string>;
  privateAttachmentId: () => Promise<string>;
  agenda: () => Promise<AgendaFixtures>;
  voting: () => Promise<VotingFixtures>;
  organisations: () => Promise<OrganisationsFixtures>;
  delegations: () => Promise<DelegationsFixtures>;
  proposals: () => Promise<ProposalsFixtures>;
  decisions: () => Promise<DecisionsFixtures>;
  topics: () => Promise<TopicsFixtures>;
  dashboard: () => Promise<DashboardFixtures>;
}

export interface MatrixEntry {
  routeKey: string;
  buildRequest: (ctx: FixtureIds) => Promise<MatrixRequest>;
  expected: Record<ActorKey, number[]>;
}

export const jsonRequest = (method: string, path: string, body: unknown): MatrixRequest => ({
  method,
  path,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const everyone = (status: number): MatrixEntry['expected'] => ({
  anon: [status],
  member: [status],
  banned: [status],
  dashMgr: [status],
  oppMgr: [status],
  admin: [status],
});

export const signedIn = (status: number): MatrixEntry['expected'] => ({
  ...everyone(status),
  anon: [401],
});

export const adminOnly = (status: number): MatrixEntry['expected'] => ({
  ...signedIn(403),
  admin: [status],
});

/**
 * Builds matrix entries from fixtures. `route` holds the registered path; `ids` fills its
 * parameters from the fixtures, in order.
 */
export function entriesFor<TFixtures>(fixturesOf: (ctx: FixtureIds) => Promise<TFixtures>) {
  return (
    route: string,
    expected: MatrixEntry['expected'],
    ids: (fixtures: TFixtures) => string[] = () => [],
    body?: (fixtures: TFixtures) => unknown,
    query = '',
  ): MatrixEntry => {
    const [method = '', path = ''] = route.split(' ');
    return {
      routeKey: `${method} /api/v1${path}`,
      expected,
      buildRequest: async (ctx) => {
        const fixtures = await fixturesOf(ctx);
        const values = ids(fixtures);
        const url = `/api/v1${path.replace(/:\w+/g, () => values.shift() ?? 'missing')}${query}`;
        return body ? jsonRequest(method, url, body(fixtures)) : { method, path: url };
      },
    };
  };
}
