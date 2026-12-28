import { DEFAULT_GA_RULES } from '@ga-app/shared';
import type { OrganisationsFixtures } from './national-organisations-fixtures.js';
import { adminOnly, entriesFor, type MatrixEntry, signedIn } from './types.js';

const BASE = '/national-organisations';
const WEIGHTS = '/voting-weights/:eventId';
const VALUES = { sectionCount: 4, hasVotingRight: true };
const entry = entriesFor((ctx) => ctx.organisations());
const event = (f: OrganisationsFixtures) => [f.eventId];
const one = (f: OrganisationsFixtures) => [f.id];
const region = (f: OrganisationsFixtures) => [f.regionId];
const REGION = { organisationCodes: [], coordinatorIds: ['delegate_nl'] };

export const ORGANISATIONS_MATRIX: MatrixEntry[] = [
  entry(`GET ${BASE}`, signedIn(200)),
  entry(`GET ${BASE}/export`, adminOnly(200)),
  entry(
    `POST ${BASE}`,
    adminOnly(201),
    () => [],
    () => ({ code: 'NL', name: 'Netherlands', ...VALUES }),
  ),
  entry(
    `PUT ${BASE}/values`,
    adminOnly(200),
    () => [],
    ({ id }) => ({ organisations: [{ id, ...VALUES }] }),
  ),
  entry(`PUT ${BASE}/:id`, adminOnly(200), one, () => ({ code: 'BE', name: 'België', ...VALUES })),
  entry(`DELETE ${BASE}/:id`, adminOnly(204), one),
  entry('GET /regions', adminOnly(200)),
  entry(
    'POST /regions',
    adminOnly(201),
    () => [],
    () => ({ name: 'South', ...REGION, updatedAt: null }),
  ),
  entry('PUT /regions/:id', adminOnly(200), region, ({ regionUpdatedAt }) => ({
    name: 'Far north',
    ...REGION,
    updatedAt: regionUpdatedAt,
  })),
  entry('DELETE /regions/:id', adminOnly(204), region),
  entry(`GET ${WEIGHTS}`, signedIn(200), event),
  entry(`GET ${WEIGHTS}/export`, signedIn(200), event),
  entry(`PUT ${WEIGHTS}`, adminOnly(200), event, () => ({
    hasOnlineVoting: false,
    equalShare: DEFAULT_GA_RULES.equalVoteShare,
    basis: [{ code: 'BE', sectionCount: 3, hasVotingRight: true }],
  })),
  entry(`DELETE ${WEIGHTS}`, adminOnly(204), event),
  {
    routeKey: `POST /api/v1${BASE}/import`,
    expected: adminOnly(200),
    buildRequest: async () => {
      const form = new FormData();
      form.append(
        'file',
        new File(['Code,Country,Sections,Right to vote\nIT,Italy,50,yes'], 'a.csv'),
      );
      return { method: 'POST', path: `/api/v1${BASE}/import`, body: form };
    },
  },
];
