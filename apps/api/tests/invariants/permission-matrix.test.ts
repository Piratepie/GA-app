import { PERMISSIONS } from '@ga-app/shared';
import {
  createCategoryRow,
  createGaEventRow,
  createSessionCookie,
  resetDatabase,
  seedBaseFixtures,
} from '@ga-app/test-utils';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inspectAppRoutePolicies } from '../../src/core/permissions/policies.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { AGENDA_MATRIX } from './matrix/agenda.js';
import { type AgendaFixtures, createAgendaFixtures } from './matrix/agenda-fixtures.js';
import { DASHBOARD_MATRIX } from './matrix/dashboard.js';
import { createDashboardFixtures, type DashboardFixtures } from './matrix/dashboard-fixtures.js';
import { DECISIONS_MATRIX } from './matrix/decisions.js';
import { createDecisionsFixtures, type DecisionsFixtures } from './matrix/decisions-fixtures.js';
import { DELEGATIONS_MATRIX } from './matrix/delegations.js';
import {
  createDelegationsFixtures,
  type DelegationsFixtures,
} from './matrix/delegations-fixtures.js';
import { ORGANISATIONS_MATRIX } from './matrix/national-organisations.js';
import {
  createOrganisationsFixtures,
  type OrganisationsFixtures,
} from './matrix/national-organisations-fixtures.js';
import { NOTIFICATIONS_MATRIX } from './matrix/notifications.js';
import {
  ACTIVITY_MATRIX,
  PERMISSION_ROUTES,
  REHEARSAL_MATRIX,
  ROLES_MATRIX,
} from './matrix/permissions.js';
import { PROPOSALS_MATRIX } from './matrix/proposals.js';
import { createProposalsFixtures, type ProposalsFixtures } from './matrix/proposals-fixtures.js';
import { STARTING_ORGANISATION_MATRIX } from './matrix/starting-organisation.js';
import { TOPICS_MATRIX } from './matrix/topics.js';
import { createTopicsFixtures, type TopicsFixtures } from './matrix/topics-fixtures.js';
import type { ActorKey, FixtureIds, MatrixEntry } from './matrix/types.js';
import { VOTING_MATRIX } from './matrix/voting.js';
import { createVotingFixtures, type VotingFixtures } from './matrix/voting-fixtures.js';

describe('INVARIANT #2: Exhaustive Role x Route Permission Matrix (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let cookies: Record<ActorKey, string | null>;
  let pngBuffer: Buffer;

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set by globalSetup');
    bundle = await createTestAppBundle(dbUrl, {
      OAUTH_CLIENT_ID: 'id',
      OAUTH_CLIENT_SECRET: 'secret',
    });
    pngBuffer = await sharp({
      create: {
        width: 80,
        height: 80,
        channels: 4,
        background: { r: 0, g: 174, b: 239, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
  });

  afterAll(async () => {
    for (const domain of restoreSqlByDomain.keys()) {
      await bundle.prismaHandle.pool.query(`DROP SCHEMA IF EXISTS "matrix_snap_${domain}" CASCADE`);
    }
    await bundle.cleanup();
  });

  type SnapshotDomain =
    | 'base'
    | 'agenda'
    | 'organisations'
    | 'delegations'
    | 'proposals'
    | 'decisions'
    | 'voting'
    | 'topics'
    | 'dashboard';

  let scrutineerCookie = '';
  let baseCategoryId = '';
  let baseEventId = '';
  let baseImageId = '';
  let basePrivateAttachmentId = '';
  let allPublicTables: Array<{ table: string; columns: string }> = [];

  const restoreSqlByDomain = new Map<SnapshotDomain, string>();
  const domainFixtures: {
    agenda?: AgendaFixtures;
    organisations?: OrganisationsFixtures;
    delegations?: DelegationsFixtures;
    proposals?: ProposalsFixtures;
    decisions?: DecisionsFixtures;
    voting?: VotingFixtures;
    topics?: TopicsFixtures;
    dashboard?: DashboardFixtures;
  } = {};

  let activeDomain: SnapshotDomain | null = null;
  let activeDirty = true;

  async function captureSnapshot(domain: SnapshotDomain): Promise<void> {
    const { pool } = bundle.prismaHandle;
    const schema = `matrix_snap_${domain}`;
    const client = await pool.connect();
    try {
      if (allPublicTables.length === 0) {
        const { rows } = await client.query<{ table_name: string; column_name: string }>(
          `SELECT table_name, column_name
           FROM information_schema.columns
           WHERE table_schema = 'public'
             AND table_name != '_prisma_migrations'
             AND is_generated = 'NEVER'
           ORDER BY table_name, ordinal_position`,
        );
        const byTable = new Map<string, string[]>();
        for (const row of rows) {
          const cols = byTable.get(row.table_name) ?? [];
          cols.push(`"${row.column_name}"`);
          byTable.set(row.table_name, cols);
        }
        allPublicTables = [...byTable.entries()].map(([table, cols]) => ({
          table,
          columns: cols.join(', '),
        }));
      }
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE; CREATE SCHEMA "${schema}";`);
      const populatedTables: Array<{ table: string; columns: string }> = [];
      for (const entry of allPublicTables) {
        const { rowCount } = await client.query(`SELECT 1 FROM public."${entry.table}" LIMIT 1`);
        if (rowCount && rowCount > 0) {
          await client.query(
            `CREATE UNLOGGED TABLE "${schema}"."${entry.table}" AS SELECT ${entry.columns} FROM public."${entry.table}"`,
          );
          populatedTables.push(entry);
        }
      }
      const sql = [
        "SET LOCAL session_replication_role = 'replica';",
        ...allPublicTables.map(({ table }) => `DELETE FROM public."${table}";`),
        ...populatedTables.map(
          ({ table, columns }) =>
            `INSERT INTO public."${table}" (${columns}) SELECT ${columns} FROM "${schema}"."${table}";`,
        ),
      ].join('\n');
      restoreSqlByDomain.set(domain, sql);
    } finally {
      client.release();
    }
  }

  async function restoreSnapshot(domain: SnapshotDomain): Promise<void> {
    const sql = restoreSqlByDomain.get(domain);
    if (!sql) throw new Error(`Snapshot "${domain}" was not captured`);
    const client = await bundle.prismaHandle.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async function initBaseSnapshot(): Promise<void> {
    if (restoreSqlByDomain.has('base')) return;
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);

    const [
      memberSession,
      bannedSession,
      dashSession,
      oppSession,
      adminSession,
      scrutineerSession,
      cat,
      ev,
    ] = await Promise.all([
      createSessionCookie(bundle.prismaHandle.pool, 'delegate_nl'),
      createSessionCookie(bundle.prismaHandle.pool, 'banned_user'),
      createSessionCookie(bundle.prismaHandle.pool, 'dashboard_mgr'),
      createSessionCookie(bundle.prismaHandle.pool, 'opp_mgr'),
      createSessionCookie(bundle.prismaHandle.pool, 'admin'),
      createSessionCookie(bundle.prismaHandle.pool, 'scrutineer'),
      createCategoryRow(bundle.prismaHandle.pool, { name: 'Matrix Cat' }),
      createGaEventRow(bundle.prismaHandle.pool, { name: 'Matrix Event' }),
    ]);

    cookies = {
      anon: null,
      member: memberSession.cookieHeader,
      banned: bannedSession.cookieHeader,
      dashMgr: dashSession.cookieHeader,
      oppMgr: oppSession.cookieHeader,
      admin: adminSession.cookieHeader,
    };
    scrutineerCookie = scrutineerSession.cookieHeader;
    baseCategoryId = cat.id;
    baseEventId = ev.id;

    const imgForm = new FormData();
    imgForm.append(
      'file',
      new File([new Uint8Array(pngBuffer)], 'logo.png', { type: 'image/png' }),
    );
    const attForm = new FormData();
    attForm.append(
      'file',
      new File([Buffer.from('%PDF-1.4\nhello')], 'private.pdf', { type: 'application/pdf' }),
    );
    attForm.append('kind', 'PRIVATE_ATTACHMENT');

    const [imgRes, attRes] = await Promise.all([
      bundle.app.request('/api/v1/media/images', {
        method: 'POST',
        headers: { Cookie: adminSession.cookieHeader },
        body: imgForm,
      }),
      bundle.app.request('/api/v1/media/attachments', {
        method: 'POST',
        headers: { Cookie: memberSession.cookieHeader },
        body: attForm,
      }),
    ]);
    expect(imgRes.status).toBe(201);
    expect(attRes.status).toBe(201);
    baseImageId = ((await imgRes.json()) as { id: string }).id;
    basePrivateAttachmentId = ((await attRes.json()) as { id: string }).id;

    await captureSnapshot('base');
    activeDomain = 'base';
    activeDirty = false;
  }

  async function ensureDomainSnapshot(domain: SnapshotDomain): Promise<FixtureIds> {
    await initBaseSnapshot();
    if (!restoreSqlByDomain.has(domain)) {
      if (activeDomain !== 'base' || activeDirty) {
        await restoreSnapshot('base');
      }
      switch (domain) {
        case 'agenda':
          domainFixtures.agenda = await createAgendaFixtures(bundle, baseEventId);
          break;
        case 'organisations':
          domainFixtures.organisations = await createOrganisationsFixtures(bundle);
          break;
        case 'delegations':
          domainFixtures.delegations = await createDelegationsFixtures(bundle, baseEventId);
          break;
        case 'proposals':
          domainFixtures.proposals = await createProposalsFixtures(bundle, baseEventId);
          break;
        case 'decisions':
          domainFixtures.decisions = await createDecisionsFixtures(bundle);
          break;
        case 'voting':
          domainFixtures.voting = await createVotingFixtures(bundle);
          break;
        case 'topics':
          domainFixtures.topics = await createTopicsFixtures(bundle);
          break;
        case 'dashboard':
          domainFixtures.dashboard = await createDashboardFixtures(bundle);
          break;
        case 'base':
          break;
      }
      await captureSnapshot(domain);
      activeDomain = domain;
      activeDirty = false;
    } else if (activeDomain !== domain || activeDirty) {
      await restoreSnapshot(domain);
      activeDomain = domain;
      activeDirty = false;
    }

    return {
      categoryId: baseCategoryId,
      eventId: baseEventId,
      pngBuffer,
      imageId: async () => baseImageId,
      privateAttachmentId: async () => basePrivateAttachmentId,
      agenda: async () => {
        if (!domainFixtures.agenda) throw new Error('agenda fixtures not initialized');
        return domainFixtures.agenda;
      },
      organisations: async () => {
        if (!domainFixtures.organisations)
          throw new Error('organisations fixtures not initialized');
        return domainFixtures.organisations;
      },
      delegations: async () => {
        if (!domainFixtures.delegations) throw new Error('delegations fixtures not initialized');
        return domainFixtures.delegations;
      },
      proposals: async () => {
        if (!domainFixtures.proposals) throw new Error('proposals fixtures not initialized');
        return domainFixtures.proposals;
      },
      decisions: async () => {
        if (!domainFixtures.decisions) throw new Error('decisions fixtures not initialized');
        return domainFixtures.decisions;
      },
      voting: async () => {
        if (!domainFixtures.voting) throw new Error('voting fixtures not initialized');
        return domainFixtures.voting;
      },
      topics: async () => {
        if (!domainFixtures.topics) throw new Error('topics fixtures not initialized');
        return domainFixtures.topics;
      },
      dashboard: async () => {
        if (!domainFixtures.dashboard) throw new Error('dashboard fixtures not initialized');
        return domainFixtures.dashboard;
      },
    };
  }

  const validConfigPayload = () => ({
    appTitle: 'Assembly app',
    appSubtitle: 'Updated',
    supportEmail: 'support@esn.org',
    appLogoMediaId: null,
    appLogoDarkMediaId: null,
    timezone: 'Europe/Brussels',
    usersOriginDisplay: 'section',
    hideQATopics: false,
    hideOpportunities: false,
    hideVoting: false,
    hideAgenda: false,
    hideProposals: false,
    hideBadges: false,
    enabledLanguages: ['en'],
    defaultLanguage: 'en',
    votingEntityLabel: 'Section',
    privacyPolicyUrl: '',
    legalEntityName: 'ESN',
    administrators: ['admin'],
    dashboardManagers: ['dashboard_mgr'],
    opportunitiesManagers: ['opp_mgr'],
    bannedUsers: ['banned_user'],
    allowedCountries: [],
    allowedSections: [],
    roleMapping: {
      INTERNATIONAL_BOARD: ['international.president'],
      INTERNATIONAL_SECRETARIAT: ['international.officestaff'],
      INTERNATIONAL_GA_CT: ['international.cnradmin'],
      INTERNATIONAL_AB: ['international.ab.*'],
      INTERNATIONAL_AC: ['international.ac.*'],
      INTERNATIONAL_LEVEL: ['international.*'],
      NATIONAL_BOARD: ['national.regularboardmember'],
      NATIONAL_LEVEL: ['national.*'],
      LOCAL_BOARD: ['local.regularboardmember'],
      LOCAL_LEVEL: ['local.*'],
    },
    votingRules: {
      excludeAbstentions: true,
      simpleStrict: true,
      twoThirdsInclusive: true,
    },
  });

  const BASE_MATRIX: MatrixEntry[] = [
    {
      routeKey: 'GET /health',
      buildRequest: async () => ({ method: 'GET', path: '/health' }),
      expected: {
        anon: [200],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/openapi.json',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/openapi.json' }),
      expected: {
        anon: [200],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/auth/providers',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/auth/providers' }),
      expected: {
        anon: [200],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/auth/session',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/auth/session' }),
      expected: {
        anon: [200],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/auth/cas/login',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/auth/cas/login' }),
      expected: {
        anon: [302],
        member: [302],
        banned: [302],
        dashMgr: [302],
        oppMgr: [302],
        admin: [302],
      },
    },
    {
      routeKey: 'GET /api/v1/auth/cas/callback',
      buildRequest: async () => ({
        method: 'GET',
        path: '/api/v1/auth/cas/callback',
        headers: { Accept: 'application/json' },
      }),
      expected: {
        anon: [401],
        member: [401],
        banned: [401],
        dashMgr: [401],
        oppMgr: [401],
        admin: [401],
      },
    },
    {
      routeKey: 'GET /api/v1/auth/oauth/login',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/auth/oauth/login' }),
      expected: {
        anon: [302],
        member: [302],
        banned: [302],
        dashMgr: [302],
        oppMgr: [302],
        admin: [302],
      },
    },
    {
      routeKey: 'GET /api/v1/auth/oauth/callback',
      buildRequest: async () => ({
        method: 'GET',
        path: '/api/v1/auth/oauth/callback',
        headers: { Accept: 'application/json' },
      }),
      expected: {
        anon: [401],
        member: [401],
        banned: [401],
        dashMgr: [401],
        oppMgr: [401],
        admin: [401],
      },
    },
    {
      routeKey: 'GET /api/v1/auth/me',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/auth/me' }),
      expected: {
        anon: [401],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'POST /api/v1/auth/logout',
      buildRequest: async () => ({ method: 'POST', path: '/api/v1/auth/logout' }),
      expected: {
        anon: [401],
        member: [204],
        banned: [204],
        dashMgr: [204],
        oppMgr: [204],
        admin: [204],
      },
    },
    {
      routeKey: 'GET /api/v1/auth/dev/users',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/auth/dev/users' }),
      expected: {
        anon: [200],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'POST /api/v1/auth/dev/login',
      buildRequest: async () => ({
        method: 'POST',
        path: '/api/v1/auth/dev/login',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'delegate_nl' }),
      }),
      expected: {
        anon: [200],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/configurations/public',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/configurations/public' }),
      expected: {
        anon: [200],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/configurations',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/configurations' }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'PUT /api/v1/configurations',
      buildRequest: async () => ({
        method: 'PUT',
        path: '/api/v1/configurations',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validConfigPayload()),
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/configurations/users',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/configurations/users' }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/configurations/email-templates',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/configurations/email-templates' }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/configurations/email-templates/:key/:locale',
      buildRequest: async () => ({
        method: 'GET',
        path: '/api/v1/configurations/email-templates/notify-new-question/en',
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'PUT /api/v1/configurations/email-templates/:key/:locale',
      buildRequest: async () => ({
        method: 'PUT',
        path: '/api/v1/configurations/email-templates/notify-new-question/en',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: 'Updated {{title}}',
          bodyMjml:
            '<mjml><mj-body><mj-section><mj-column><mj-text>Hi {{user}}</mj-text></mj-column></mj-section></mj-body></mjml>',
        }),
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'POST /api/v1/configurations/email-templates/:key/:locale/reset',
      buildRequest: async () => ({
        method: 'POST',
        path: '/api/v1/configurations/email-templates/notify-new-question/en/reset',
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/configurations/email-templates/:key/:locale/preview',
      buildRequest: async () => ({
        method: 'GET',
        path: '/api/v1/configurations/email-templates/notify-new-question/en/preview',
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'POST /api/v1/configurations/email-templates/:key/:locale/test',
      buildRequest: async () => ({
        method: 'POST',
        path: '/api/v1/configurations/email-templates/notify-new-question/en/test',
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/categories',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/categories' }),
      expected: {
        anon: [401],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/categories/:id',
      buildRequest: async (ctx) => ({
        method: 'GET',
        path: `/api/v1/categories/${ctx.categoryId}`,
      }),
      expected: {
        anon: [401],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'POST /api/v1/categories',
      buildRequest: async () => ({
        method: 'POST',
        path: '/api/v1/categories',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'New Cat', color: 'ESNcyan' }),
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [201],
      },
    },
    {
      routeKey: 'PUT /api/v1/categories/:id',
      buildRequest: async (ctx) => ({
        method: 'PUT',
        path: `/api/v1/categories/${ctx.categoryId}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Renamed Cat', color: 'ESNorange' }),
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'POST /api/v1/categories/:id/archive',
      buildRequest: async (ctx) => ({
        method: 'POST',
        path: `/api/v1/categories/${ctx.categoryId}/archive`,
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'POST /api/v1/categories/:id/unarchive',
      buildRequest: async (ctx) => ({
        method: 'POST',
        path: `/api/v1/categories/${ctx.categoryId}/unarchive`,
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'DELETE /api/v1/categories/:id',
      buildRequest: async (ctx) => ({
        method: 'DELETE',
        path: `/api/v1/categories/${ctx.categoryId}`,
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [204],
      },
    },
    {
      routeKey: 'GET /api/v1/events',
      buildRequest: async () => ({ method: 'GET', path: '/api/v1/events' }),
      expected: {
        anon: [401],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'GET /api/v1/events/:id',
      buildRequest: async (ctx) => ({ method: 'GET', path: `/api/v1/events/${ctx.eventId}` }),
      expected: {
        anon: [401],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'POST /api/v1/events',
      buildRequest: async () => ({
        method: 'POST',
        path: '/api/v1/events',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Autumn GA' }),
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [201],
      },
    },
    {
      routeKey: 'PUT /api/v1/events/:id',
      buildRequest: async (ctx) => ({
        method: 'PUT',
        path: `/api/v1/events/${ctx.eventId}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Autumn GA Updated' }),
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'POST /api/v1/events/:id/archive',
      buildRequest: async (ctx) => ({
        method: 'POST',
        path: `/api/v1/events/${ctx.eventId}/archive`,
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'POST /api/v1/events/:id/unarchive',
      buildRequest: async (ctx) => ({
        method: 'POST',
        path: `/api/v1/events/${ctx.eventId}/unarchive`,
      }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [200],
      },
    },
    {
      routeKey: 'DELETE /api/v1/events/:id',
      buildRequest: async (ctx) => ({ method: 'DELETE', path: `/api/v1/events/${ctx.eventId}` }),
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [403],
        oppMgr: [403],
        admin: [204],
      },
    },
    {
      routeKey: 'POST /api/v1/media/images',
      buildRequest: async (ctx) => {
        const form = new FormData();
        form.append(
          'file',
          new File([new Uint8Array(ctx.pngBuffer)], 'img.png', { type: 'image/png' }),
        );
        return { method: 'POST', path: '/api/v1/media/images', body: form };
      },
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [201],
        oppMgr: [403],
        admin: [201],
      },
    },
    {
      routeKey: 'GET /api/v1/media/images/:id',
      buildRequest: async (ctx) => ({
        method: 'GET',
        path: `/api/v1/media/images/${await ctx.imageId()}`,
      }),
      expected: {
        anon: [200],
        member: [200],
        banned: [200],
        dashMgr: [200],
        oppMgr: [200],
        admin: [200],
      },
    },
    {
      routeKey: 'POST /api/v1/media/attachments',
      buildRequest: async () => {
        const form = new FormData();
        form.append(
          'file',
          new File([Buffer.from('%PDF-1.4\npub')], 'doc.pdf', { type: 'application/pdf' }),
        );
        form.append('kind', 'PUBLIC_ATTACHMENT');
        return { method: 'POST', path: '/api/v1/media/attachments', body: form };
      },
      expected: {
        anon: [401],
        member: [403],
        banned: [403],
        dashMgr: [201],
        oppMgr: [201],
        admin: [201],
      },
    },
    {
      routeKey: 'GET /api/v1/media/attachments/:id',
      buildRequest: async (ctx) => {
        const mediaFileId = await ctx.privateAttachmentId();
        await bundle.deps.prisma.opportunity.create({
          data: {
            name: 'Matrix Opportunity',
            content: '',
            yearOfCreation: 2027,
            applications: {
              create: {
                userId: 'delegate_nl',
                motivation: 'Matrix application',
                attachments: { create: { expectedAttachmentName: 'CV', mediaFileId } },
              },
            },
          },
        });
        return { method: 'GET', path: `/api/v1/media/attachments/${mediaFileId}` };
      },
      // In an application of member -> member/oppMgr/admin allowed, banned/dashMgr forbidden, anon 401
      expected: {
        anon: [401],
        member: [200],
        banned: [403],
        dashMgr: [403],
        oppMgr: [200],
        admin: [200],
      },
    },
  ];

  const MATRIX_GROUPS: ReadonlyArray<{ domain: SnapshotDomain; entries: MatrixEntry[] }> = [
    {
      domain: 'base',
      entries: [...BASE_MATRIX, ...ROLES_MATRIX, ...REHEARSAL_MATRIX, ...ACTIVITY_MATRIX],
    },
    { domain: 'agenda', entries: AGENDA_MATRIX },
    {
      domain: 'organisations',
      entries: [...ORGANISATIONS_MATRIX, ...STARTING_ORGANISATION_MATRIX],
    },
    { domain: 'proposals', entries: [...PROPOSALS_MATRIX, ...NOTIFICATIONS_MATRIX] },
    { domain: 'decisions', entries: DECISIONS_MATRIX },
    { domain: 'delegations', entries: DELEGATIONS_MATRIX },
    { domain: 'voting', entries: VOTING_MATRIX },
    { domain: 'topics', entries: TOPICS_MATRIX },
    { domain: 'dashboard', entries: DASHBOARD_MATRIX },
  ];

  const MATRIX: Array<MatrixEntry & { domain: SnapshotDomain }> = MATRIX_GROUPS.flatMap(
    ({ domain, entries }) => entries.map((entry) => ({ ...entry, domain })),
  );

  it('covers 100% of registered routes in app.routes (zero omitted routes)', () => {
    const inspected = inspectAppRoutePolicies(bundle.app);
    const matrixKeys = new Set(MATRIX.map((m) => m.routeKey));
    const missing: string[] = [];

    for (const key of inspected.policyByRoute.keys()) {
      // SSE streams stay open, so their dedicated integration test covers them
      if (key.startsWith('GET /api/v1/sse/')) continue;
      if (!matrixKeys.has(key)) {
        missing.push(key);
      }
    }

    expect(missing).toEqual([]);
  });

  const adminOnlyMatrix = MATRIX.filter(
    (entry) =>
      entry.expected.banned.includes(403) &&
      !entry.expected.admin.includes(403) &&
      [entry.expected.dashMgr, entry.expected.oppMgr].some((s) => s.includes(403)),
  );

  it('enforces exact expected status codes for every role x route entry', async () => {
    const actors: ActorKey[] = ['anon', 'member', 'banned', 'dashMgr', 'oppMgr', 'admin'];

    const runActorCheck = async (
      entry: (typeof MATRIX)[number],
      actor: ActorKey,
      fixtures: FixtureIds,
    ) => {
      const req = await entry.buildRequest(fixtures);
      const headers: Record<string, string> = { ...(req.headers ?? {}) };
      const cookie = cookies[actor];
      if (cookie) {
        headers.Cookie = cookie;
      }

      const res = await bundle.app.request(req.path, {
        method: req.method,
        headers,
        body: req.body,
      });

      if (req.method !== 'GET' && res.status !== 401 && res.status !== 403) {
        activeDirty = true;
      }

      expect(
        entry.expected[actor],
        `Route [${entry.routeKey}] for actor [${actor}] returned ${res.status}`,
      ).toContain(res.status);
    };

    for (const entry of MATRIX) {
      const isGet = entry.routeKey.startsWith('GET ');
      const readOnlyActors = isGet
        ? actors
        : actors.filter((a) => entry.expected[a].every((s) => s === 401 || s === 403));
      const mutatingActors = isGet
        ? []
        : actors.filter((a) => !entry.expected[a].every((s) => s === 401 || s === 403));

      if (readOnlyActors.length > 0) {
        const fixtures = await ensureDomainSnapshot(entry.domain);
        await Promise.all(readOnlyActors.map((actor) => runActorCheck(entry, actor, fixtures)));
      }
      for (const actor of mutatingActors) {
        const fixtures = await ensureDomainSnapshot(entry.domain);
        await runActorCheck(entry, actor, fixtures);
      }
    }
  });

  async function setScrutineerPermission(permission: (typeof PERMISSIONS)[number]): Promise<void> {
    const { pool } = bundle.prismaHandle;
    await pool.query(
      `INSERT INTO permission_roles (id, name, permissions, esn_roles, updated_at)
       VALUES ('test-perm-role', 'Role under test', $1, '{}', NOW())
       ON CONFLICT (id) DO UPDATE SET permissions = EXCLUDED.permissions`,
      [[permission]],
    );
    await pool.query(
      `INSERT INTO permission_role_members (role_id, user_id)
       VALUES ('test-perm-role', 'scrutineer')
       ON CONFLICT DO NOTHING`,
    );
  }

  let openedByPermission: Map<(typeof PERMISSIONS)[number], string[]> | null = null;

  async function evaluateAllPermissions(): Promise<Map<(typeof PERMISSIONS)[number], string[]>> {
    if (openedByPermission) return openedByPermission;
    const result = new Map<(typeof PERMISSIONS)[number], string[]>(PERMISSIONS.map((p) => [p, []]));
    const byDomain = new Map<SnapshotDomain, typeof adminOnlyMatrix>();
    for (const entry of adminOnlyMatrix) {
      const list = byDomain.get(entry.domain) ?? [];
      list.push(entry);
      byDomain.set(entry.domain, list);
    }

    const expectedRouteSets = new Map(
      PERMISSIONS.map((p) => [
        p,
        new Set(PERMISSION_ROUTES[p].map((key) => key.replace(' ', ' /api/v1'))),
      ]),
    );

    const runEntry = async (
      permission: (typeof PERMISSIONS)[number],
      entry: (typeof adminOnlyMatrix)[number],
      fixtures: FixtureIds,
      opened: string[],
    ) => {
      const req = await entry.buildRequest(fixtures);
      const res = await bundle.app.request(req.path, {
        method: req.method,
        headers: { ...req.headers, Cookie: scrutineerCookie },
        body: req.body,
      });
      if (res.status === 403) return;
      expect(
        entry.expected.admin,
        `Permission "${permission}" on ${entry.routeKey} returned ${res.status}`,
      ).toContain(res.status);
      opened.push(entry.routeKey);
      if (req.method !== 'GET') {
        activeDirty = true;
      }
    };

    for (const [domain, entries] of byDomain) {
      for (const permission of PERMISSIONS) {
        const expectedOpen = expectedRouteSets.get(permission) ?? new Set<string>();
        const readOnlyEntries = entries.filter(
          (e) => e.routeKey.startsWith('GET ') || !expectedOpen.has(e.routeKey),
        );
        const mutatingOpenEntries = entries.filter(
          (e) => !e.routeKey.startsWith('GET ') && expectedOpen.has(e.routeKey),
        );

        const opened = result.get(permission) ?? [];
        if (readOnlyEntries.length > 0) {
          const fixtures = await ensureDomainSnapshot(domain);
          await setScrutineerPermission(permission);
          const BATCH_SIZE = 12;
          for (let i = 0; i < readOnlyEntries.length; i += BATCH_SIZE) {
            await Promise.all(
              readOnlyEntries
                .slice(i, i + BATCH_SIZE)
                .map((entry) => runEntry(permission, entry, fixtures, opened)),
            );
          }
        }
        for (const entry of mutatingOpenEntries) {
          const fixtures = await ensureDomainSnapshot(domain);
          await setScrutineerPermission(permission);
          await runEntry(permission, entry, fixtures, opened);
        }
      }
    }
    openedByPermission = result;
    return result;
  }

  it.each(PERMISSIONS)('"%s" opens exactly the routes it is meant for', async (permission) => {
    const opened = (await evaluateAllPermissions()).get(permission) ?? [];
    expect([...opened].sort()).toEqual(
      PERMISSION_ROUTES[permission].map((key) => key.replace(' ', ' /api/v1')).sort(),
    );
  });
});
