import type { AdminConfiguration, LiveMessageDto } from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { completeLogin } from '../../src/core/auth/service.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createLiveTopic, createTopicContext } from '../setup/topics.js';

// Spelled like ESN Accounts does
const CHAIR = 'International.agmchair';
const PRESIDENT = 'international.president';

describe('The GA Chairing Team administers the app (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    bundle = await createTestAppBundle(dbUrl);
  });

  afterAll(async () => {
    await bundle.cleanup();
  });

  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
    admin = await apiAs(bundle, 'admin');
  });

  /** Signs in with these roles in ESN Accounts. */
  const signIn = async (userId: string, roles: string[]) => {
    const user = await prisma().user.findUniqueOrThrow({ where: { id: userId } });
    await completeLogin(
      prisma(),
      bundle.deps.env,
      { ...user, userId, roles, oauthSubject: undefined },
      {},
    );
    return apiAs(bundle, userId);
  };
  const prisma = () => bundle.deps.prisma;
  const isAdmin = async (client: ApiClient) =>
    (await client('GET', '/configurations')).status === 200;
  const settings = () => expectOk(admin<AdminConfiguration>('GET', '/configurations'));
  const save = async (change: Partial<AdminConfiguration>) =>
    expectOk(
      admin<AdminConfiguration>('PUT', '/configurations', { ...(await settings()), ...change }),
    );

  it('makes each position an administrator, for as long as they have it', async () => {
    for (const role of [CHAIR, 'international.cnradmin', 'international.cnrsecretary']) {
      const laptop = await signIn('delegate_nl', [role]);
      expect(await isAdmin(laptop)).toBe(true);
      expect(await settings()).toMatchObject({
        administrators: ['admin'],
        teamAdministrators: ['delegate_nl'],
      });
      // Also on the device where they were signed in already
      await signIn('delegate_nl', ['local.member']);
      expect(await isAdmin(laptop)).toBe(false);
      expect((await settings()).teamAdministrators).toEqual([]);
    }
  });

  it('gives nothing to the International Board, not even with a leftover role in the team', async () => {
    expect(await isAdmin(await signIn('board_member', [PRESIDENT]))).toBe(false);
    expect(await isAdmin(await signIn('board_member', [PRESIDENT, CHAIR]))).toBe(false);
  });

  it('keeps administrators who were added by name, whatever their role', async () => {
    const client = await signIn('delegate_nl', [CHAIR]);
    await save({ administrators: ['admin', 'delegate_nl'] });
    await signIn('delegate_nl', ['local.member']);
    expect(await isAdmin(client)).toBe(true);
  });

  it('does not add the team by name when somebody saves the settings', async () => {
    const client = await signIn('delegate_nl', [CHAIR]);
    await save({ appTitle: 'Changed' });
    await signIn('delegate_nl', ['local.member']);
    expect(await isAdmin(client)).toBe(false);
  });

  it('stops at once when an administrator blocks the member, but not by way of a message', async () => {
    const client = await signIn('delegate_nl', [CHAIR]);
    const topic = await createLiveTopic(admin, await createTopicContext(admin));
    const { id } = await expectOk(
      client<LiveMessageDto>('POST', `/topics/${topic.id}/messages`, {
        type: 'QUESTION',
        summary: 'Hello?',
        text: '',
        anonymous: true,
      }),
    );
    const ban = await admin('POST', `/topics/${topic.id}/messages/${id}/delete-and-ban`);
    expect(ban).toMatchObject({ status: 409, body: { error: { code: 'CANNOT_BAN_ADMIN' } } });
    expect(await isAdmin(client)).toBe(true);

    await save({ bannedUsers: ['delegate_nl'] });
    expect(await isAdmin(client)).toBe(false);
  });

  it('lets the team in when only some countries may sign in, and nobody who has left it', async () => {
    await save({ allowedCountries: ['Italy'] });
    const laptop = await signIn('delegate_nl', [CHAIR]);
    expect(await isAdmin(laptop)).toBe(true);
    await expect(signIn('delegate_nl', ['local.member'])).rejects.toMatchObject({
      code: 'LOGIN_RESTRICTED',
    });
    expect(await isAdmin(laptop)).toBe(false);
  });

  it('asks the team to sign in again after 30 days, because roles come with the login', async () => {
    const client = await signIn('delegate_nl', [CHAIR]);
    const signedInDaysAgo = (days: number) =>
      prisma().user.updateMany({
        where: { id: { in: ['delegate_nl', 'admin'] } },
        data: { lastLoginAt: new Date(Date.now() - days * 24 * 60 * 60_000) },
      });
    await signedInDaysAgo(29);
    expect(await isAdmin(client)).toBe(true);
    await signedInDaysAgo(31);
    expect((await client('GET', '/auth/me')).status).toBe(401);
    expect((await settings()).teamAdministrators).toEqual([]);
    expect(await isAdmin(admin)).toBe(true);
  });

  it('can be switched off and on', async () => {
    const client = await signIn('delegate_nl', [CHAIR]);
    await save({ gaCtAreAdministrators: false });
    expect(await isAdmin(client)).toBe(false);

    // A change that does not mention it leaves it off
    const { gaCtAreAdministrators: isOn, ...rest } = await settings();
    expect(isOn).toBe(false);
    await expectOk(admin('PUT', '/configurations', rest));
    expect(await isAdmin(client)).toBe(false);

    await save({ gaCtAreAdministrators: true });
    expect(await isAdmin(client)).toBe(true);
  });
});
