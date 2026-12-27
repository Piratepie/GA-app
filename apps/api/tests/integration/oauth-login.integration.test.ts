import {
  type FakeCasUser,
  getCasCallbackTicket,
  resetDatabase,
  type StartedFakeCas,
  seedBaseFixtures,
  startInProcessFakeCas,
} from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ensureUserStubs } from '../../src/core/db/users.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

const NORA: FakeCasUser = {
  username: 'nora',
  email: 'nora@esn.example',
  sc: 'NL-LEID-ESN',
  first: 'Nora',
  last: 'Delegate',
  roles: ['national.regularboardmember'],
  groups: { 42: 'NATIONAL_ORGANISATION:president' },
  section: 'ESN Leiden',
  country: 'Netherlands',
  picture: '',
};

describe('OAuth login of ESN Accounts, against the practice server', () => {
  let esnAccounts: StartedFakeCas;
  let bundle: TestAppBundle;
  // The practice server reads this object, so a test can change what it says about Nora
  const nora: FakeCasUser = { ...NORA };
  const founder: FakeCasUser = { ...NORA, username: 'founder', email: 'founder@esn.example' };

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    esnAccounts = await startInProcessFakeCas([nora, founder]);
    bundle = await createTestAppBundle(dbUrl, {
      CAS_URL: esnAccounts.url,
      OAUTH_URL: esnAccounts.oauth.url,
      OAUTH_CLIENT_ID: esnAccounts.oauth.clientId,
      OAUTH_CLIENT_SECRET: esnAccounts.oauth.clientSecret,
      BOOTSTRAP_ADMIN: 'founder',
    });
  });

  afterAll(async () => {
    await bundle.cleanup();
    await esnAccounts.stop();
  });

  beforeEach(async () => {
    Object.assign(nora, NORA, { sub: undefined, emailVerified: true });
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
  });

  const findUser = (id: string) => bundle.deps.prisma.user.findUnique({ where: { id } });

  /** Goes to ESN Accounts and back, up to the point where the browser opens the callback. */
  async function goToEsnAccounts(username = 'nora', returnTo = '/profile') {
    const start = await bundle.app.request(`/api/v1/auth/oauth/login?returnTo=${returnTo}`);
    const authorizeUrl = new URL(start.headers.get('location') ?? '');
    authorizeUrl.searchParams.set('user', username);
    const answer = await fetch(authorizeUrl, { redirect: 'manual' });
    const callback = new URL(answer.headers.get('location') ?? '');
    const cookie = start.headers.get('set-cookie') ?? '';
    return { callback: `${callback.pathname}${callback.search}`, cookie };
  }

  const openCallback = (callback: string, cookie: string) =>
    bundle.app.request(callback, { headers: { Cookie: cookie.split(';')[0] ?? '' } });

  async function signInWithOAuth(username?: string) {
    const { callback, cookie } = await goToEsnAccounts(username);
    return openCallback(callback, cookie);
  }

  async function signInWithCas(username = 'nora') {
    const start = await bundle.app.request('/api/v1/auth/cas/login');
    const casUrl = new URL(start.headers.get('location') ?? '');
    const callback = casUrl.searchParams.get('service') ?? '';
    const nonce = new URL(callback).searchParams.get('nonce') ?? '';
    const cookie = (start.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const ticket = await getCasCallbackTicket(esnAccounts.url, callback, username);
    return bundle.app.request(
      `/api/v1/auth/cas/callback?nonce=${encodeURIComponent(nonce)}&ticket=${encodeURIComponent(ticket)}`,
      { headers: { Cookie: cookie } },
    );
  }

  function expectSignedIn(res: Response, page = '/profile') {
    expect(res.headers.get('location')).toBe(`http://localhost:5173${page}`);
    expect(res.headers.get('set-cookie')).toContain('ga_session=');
  }

  function expectRefused(res: Response, code: string) {
    expect(res.headers.get('location')).toBe(`http://localhost:5173/auth?error=${code}`);
    expect(res.headers.get('set-cookie') ?? '').not.toContain('ga_session=');
  }

  it('signs a new person in, without a section, country or rights that nobody told us', async () => {
    expectSignedIn(await signInWithOAuth());

    expect(await findUser('nora')).toMatchObject({
      email: 'nora@esn.example',
      firstName: 'Nora',
      lastName: 'Delegate',
      roles: ['NATIONAL_ORGANISATION:president'],
      country: '',
      isAdmin: false,
    });
  });

  it('makes the chair of the General Assembly an administrator, as the older login does', async () => {
    nora.groups = { 7: 'BODY:ga-chair' };
    const res = await signInWithOAuth();
    expectSignedIn(res);
    const cookie = /ga_session=[^;]+/.exec(res.headers.get('set-cookie') ?? '')?.[0] ?? '';
    const settings = await bundle.app.request('/api/v1/configurations', {
      headers: { Cookie: cookie },
    });
    expect(settings.status).toBe(200);
  });

  it('keeps the state in a cookie that scripts cannot read and that works once', async () => {
    const { callback, cookie } = await goToEsnAccounts();
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');

    const res = await openCallback(callback, cookie);
    expect(res.headers.get('set-cookie')).toMatch(/ga_oauth=;[^,]*Max-Age=0/);
    // The code cannot be used again either, even by somebody who kept the cookie
    expectRefused(await openCallback(callback, cookie), 'OAUTH_FAILED');
  });

  it('refuses the answer to a login that another browser started', async () => {
    const attacker = await goToEsnAccounts('founder');
    expectRefused(await openCallback(attacker.callback, ''), 'OAUTH_FAILED');
    const victim = await goToEsnAccounts('nora');
    expectRefused(await openCallback(attacker.callback, victim.cookie), 'OAUTH_FAILED');
  });

  it('protects the cookie against other sites on the same domain when the app uses HTTPS', async () => {
    const secure = await createTestAppBundle(process.env.TEST_DATABASE_URL ?? '', {
      APP_ORIGIN: 'https://ga.esn.example',
      API_ORIGIN: undefined,
      OAUTH_CLIENT_ID: 'id',
      OAUTH_CLIENT_SECRET: 'secret',
    });
    try {
      const res = await secure.app.request('http://evil.example/api/v1/auth/oauth/login');
      expect(res.headers.get('set-cookie')).toMatch(/^__Host-ga_oauth=.*Secure/);
      expect(new URL(res.headers.get('location') ?? '').searchParams.get('redirect_uri')).toBe(
        'https://ga.esn.example/api/v1/auth/oauth/callback',
      );
    } finally {
      await secure.cleanup();
    }
  });

  it('never sends people to another website after signing in', async () => {
    const { callback, cookie } = await goToEsnAccounts('nora', '//evil.example');
    const res = await openCallback(callback, cookie);
    expect(res.headers.get('location')).toBe('http://localhost:5173/dashboard');
  });

  it('finds the account from the older login and keeps its section and country', async () => {
    expectSignedIn(await signInWithCas(), '/dashboard');
    expectSignedIn(await signInWithOAuth());

    expect(await findUser('nora')).toMatchObject({
      section: 'ESN Leiden',
      sectionCode: 'NL-LEID-ESN',
      country: 'Netherlands',
    });
    // And back again
    expectSignedIn(await signInWithCas(), '/dashboard');
    expect(await bundle.deps.prisma.user.count({ where: { email: NORA.email } })).toBe(1);
  });

  it('does not open an existing account for the same username with another address', async () => {
    await signInWithCas();
    nora.email = 'somebody.else@esn.example';
    expectRefused(await signInWithOAuth(), 'OAUTH_ACCOUNT_CONFLICT');
    expect(await findUser('nora')).toMatchObject({ email: NORA.email, oauthSubject: null });

    // The older login refreshes the address; after that both work
    await signInWithCas();
    expectSignedIn(await signInWithOAuth());
  });

  it('does not open an account that has no address but was used before', async () => {
    nora.email = '';
    await signInWithCas();
    nora.email = NORA.email;
    expectRefused(await signInWithOAuth(), 'OAUTH_ACCOUNT_CONFLICT');
  });

  it('keeps knowing a person after a new username and address, and not whoever gets the old one', async () => {
    nora.sub = '4711';
    await signInWithOAuth();

    nora.sub = '9999';
    expectRefused(await signInWithOAuth(), 'OAUTH_ACCOUNT_CONFLICT');

    expect(await findUser('nora')).toMatchObject({ oauthSubject: '4711' });
    // Founder now has Nora's ID: the same person under a new username
    founder.sub = '4711';
    try {
      expectSignedIn(await signInWithOAuth('founder'));
      expect(await findUser('nora')).toMatchObject({ email: founder.email, isAdmin: false });
      expect(await findUser('founder')).toBeNull();
    } finally {
      delete founder.sub;
    }
  });

  it('takes over a placeholder that an administrator made, and the first administrator', async () => {
    await ensureUserStubs(bundle.deps.prisma, ['nora']);
    expectSignedIn(await signInWithOAuth());
    expect(await findUser('nora')).toMatchObject({ firstName: 'Nora' });

    expectSignedIn(await signInWithOAuth('founder'));
    expect(await findUser('founder')).toMatchObject({ isAdmin: true });
  });

  it('refuses an address that ESN Accounts did not confirm', async () => {
    nora.emailVerified = false;
    expectRefused(await signInWithOAuth(), 'OAUTH_EMAIL_UNVERIFIED');
    expect(await findUser('nora')).toBeNull();
  });

  it('respects the allowed countries, and says so when it does not know the country', async () => {
    const allow = (allowedCountries: string[]) =>
      bundle.deps.prisma.appConfiguration.update({ where: { id: 1 }, data: { allowedCountries } });

    await allow(['Netherlands']);
    expectRefused(await signInWithOAuth(), 'OAUTH_ORIGIN_UNKNOWN');
    await signInWithCas();
    expectSignedIn(await signInWithOAuth());
    await allow(['Italy']);
    expectRefused(await signInWithOAuth(), 'LOGIN_RESTRICTED');
  });

  it('is not there when no client ID and secret are filled in', async () => {
    const without = await createTestAppBundle(process.env.TEST_DATABASE_URL ?? '');
    try {
      expect((await without.app.request('/api/v1/auth/oauth/login')).status).toBe(404);
      const providers = await without.app.request('/api/v1/auth/providers');
      expect(await providers.json()).toMatchObject({ casEnabled: true, oauthEnabled: false });
    } finally {
      await without.cleanup();
    }
  });
});
