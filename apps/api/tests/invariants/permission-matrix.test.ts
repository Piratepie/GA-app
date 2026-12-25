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
    await bundle.cleanup();
  });

  async function seedActorsAndFixtures(): Promise<FixtureIds> {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);

    const [memberSession, bannedSession, dashSession, oppSession, adminSession] = await Promise.all(
      [
        createSessionCookie(bundle.prismaHandle.pool, 'delegate_nl'),
        createSessionCookie(bundle.prismaHandle.pool, 'banned_user'),
        createSessionCookie(bundle.prismaHandle.pool, 'dashboard_mgr'),
        createSessionCookie(bundle.prismaHandle.pool, 'opp_mgr'),
        createSessionCookie(bundle.prismaHandle.pool, 'admin'),
      ],
    );

    cookies = {
      anon: null,
      member: memberSession.cookieHeader,
      banned: bannedSession.cookieHeader,
      dashMgr: dashSession.cookieHeader,
      oppMgr: oppSession.cookieHeader,
      admin: adminSession.cookieHeader,
    };

    const cat = await createCategoryRow(bundle.prismaHandle.pool, { name: 'Matrix Cat' });
    const ev = await createGaEventRow(bundle.prismaHandle.pool, { name: 'Matrix Event' });

    // Upload 1 public image (as admin) and 1 private attachment (owned by member)
    const imgForm = new FormData();
    imgForm.append(
      'file',
      new File([new Uint8Array(pngBuffer)], 'logo.png', { type: 'image/png' }),
    );
    const imgRes = await bundle.app.request('/api/v1/media/images', {
      method: 'POST',
      headers: { Cookie: adminSession.cookieHeader },
      body: imgForm,
    });
    expect(imgRes.status).toBe(201);
    const imgJson = (await imgRes.json()) as { id: string };

    const privateAttachmentId = `matrix-priv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    let agenda: Promise<AgendaFixtures> | undefined;
    let organisations: Promise<OrganisationsFixtures> | undefined;
    let delegations: Promise<DelegationsFixtures> | undefined;
    let proposals: Promise<ProposalsFixtures> | undefined;
    let decisions: Promise<DecisionsFixtures> | undefined;
    let voting: Promise<VotingFixtures> | undefined;
    let topics: Promise<TopicsFixtures> | undefined;
    let dashboard: Promise<DashboardFixtures> | undefined;
    return {
      categoryId: cat.id,
      eventId: ev.id,
      imageId: imgJson.id,
      privateAttachmentId,
      pngBuffer,
      agenda: () => {
        agenda ??= createAgendaFixtures(bundle, ev.id);
        return agenda;
      },
      organisations: () => {
        organisations ??= createOrganisationsFixtures(bundle);
        return organisations;
      },
      delegations: () => {
        delegations ??= createDelegationsFixtures(bundle, ev.id);
        return delegations;
      },
      proposals: () => {
        proposals ??= createProposalsFixtures(bundle, ev.id);
        return proposals;
      },
      decisions: () => {
        decisions ??= createDecisionsFixtures(bundle);
        return decisions;
      },
      voting: () => {
        voting ??= createVotingFixtures(bundle);
        return voting;
      },
      topics: () => {
        topics ??= createTopicsFixtures(bundle);
        return topics;
      },
      dashboard: () => {
        dashboard ??= createDashboardFixtures(bundle);
        return dashboard;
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

  const MATRIX: MatrixEntry[] = [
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
      buildRequest: async (ctx) => ({ method: 'GET', path: `/api/v1/media/images/${ctx.imageId}` }),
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
        const existing = await bundle.deps.prisma.mediaFile.findUnique({
          where: { id: ctx.privateAttachmentId },
          select: { id: true },
        });
        if (!existing) {
          const privatePdf = Buffer.from('%PDF-1.4\nhello');
          const privateStorageKey = `attachments/private/delegate_nl/${ctx.privateAttachmentId}.pdf`;
          await bundle.deps.storage.put(privateStorageKey, privatePdf, {
            contentType: 'application/pdf',
          });
          await bundle.deps.prisma.mediaFile.create({
            data: {
              id: ctx.privateAttachmentId,
              kind: 'PRIVATE_ATTACHMENT',
              originalName: 'private.pdf',
              mimeType: 'application/pdf',
              extension: 'pdf',
              sizeBytes: privatePdf.byteLength,
              storageKey: privateStorageKey,
              thumbnailKey: null,
              ownerUserId: 'delegate_nl',
            },
          });
          await bundle.deps.prisma.opportunity.create({
            data: {
              name: 'Matrix Opportunity',
              content: '',
              yearOfCreation: new Date().getUTCFullYear(),
              publishedSince: new Date(Date.now() - 1000),
              applications: {
                create: {
                  userId: 'delegate_nl',
                  motivation: 'Matrix application',
                  attachments: {
                    create: {
                      expectedAttachmentName: 'CV',
                      mediaFileId: ctx.privateAttachmentId,
                    },
                  },
                },
              },
            },
          });
        }
        return {
          method: 'GET',
          path: `/api/v1/media/attachments/${ctx.privateAttachmentId}`,
        };
      },
      // Application attachment owned by member -> member/oppMgr/admin allowed, banned/dashMgr forbidden, anon 401
      expected: {
        anon: [401],
        member: [200],
        banned: [403],
        dashMgr: [403],
        oppMgr: [200],
        admin: [200],
      },
    },
    ...ROLES_MATRIX,
    ...REHEARSAL_MATRIX,
    ...ACTIVITY_MATRIX,
    ...AGENDA_MATRIX,
    ...ORGANISATIONS_MATRIX,
    ...STARTING_ORGANISATION_MATRIX,
    ...PROPOSALS_MATRIX,
    ...DECISIONS_MATRIX,
    ...DELEGATIONS_MATRIX,
    ...VOTING_MATRIX,
    ...TOPICS_MATRIX,
    ...DASHBOARD_MATRIX,
    ...NOTIFICATIONS_MATRIX,
  ];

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

  it('enforces exact expected status codes for every role x route entry', async () => {
    const actors: ActorKey[] = ['anon', 'member', 'banned', 'dashMgr', 'oppMgr', 'admin'];
    let fixtures = await seedActorsAndFixtures();
    let needsReseed = false;

    for (const entry of MATRIX) {
      for (const actor of actors) {
        if (needsReseed) {
          fixtures = await seedActorsAndFixtures();
          needsReseed = false;
        }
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

        // Re-seed before the next check whenever a non-GET request passed auth/RBAC middleware
        if (req.method !== 'GET' && res.status !== 401 && res.status !== 403) {
          needsReseed = true;
        }

        expect(
          entry.expected[actor],
          `Route [${entry.routeKey}] for actor [${actor}] returned ${res.status}`,
        ).toContain(res.status);
      }
    }
  });

  it.each(PERMISSIONS)('"%s" opens exactly the routes it is meant for', async (permission) => {
    const USER = 'scrutineer';
    const { pool } = bundle.prismaHandle;
    const seed = async () => {
      const fixtures = await seedActorsAndFixtures();
      const headers = { Cookie: (await createSessionCookie(pool, USER)).cookieHeader };
      await bundle.deps.prisma.permissionRole.create({
        data: {
          name: 'Role under test',
          permissions: [permission],
          members: { create: { userId: USER } },
        },
      });
      return { fixtures, headers };
    };
    let { fixtures, headers } = await seed();

    const opened: string[] = [];
    for (const entry of MATRIX) {
      // Only what administrators can do and an ordinary member who did not write it cannot
      if (!entry.expected.banned.includes(403) || entry.expected.admin.includes(403)) continue;
      if (![entry.expected.dashMgr, entry.expected.oppMgr].some((s) => s.includes(403))) continue;
      const req = await entry.buildRequest(fixtures);
      const res = await bundle.app.request(req.path, {
        method: req.method,
        headers: { ...req.headers, ...headers },
        body: req.body,
      });
      if (res.status === 403) continue;
      expect(entry.expected.admin, `${entry.routeKey} returned ${res.status}`).toContain(
        res.status,
      );
      opened.push(entry.routeKey);
      if (req.method !== 'GET') ({ fixtures, headers } = await seed());
    }
    expect(opened.sort()).toEqual(
      PERMISSION_ROUTES[permission].map((key) => key.replace(' ', ' /api/v1')).sort(),
    );
  });
});
