import { describe, expect, it } from 'vitest';
import { OAuthProvider } from '../../src/core/auth/oauth-provider.js';

const CALLBACK = 'https://ga.example.org/api/v1/auth/oauth/callback';
const PROFILE = {
  sub: '4711',
  preferred_username: 'Nora.Delegate',
  given_name: 'Nora',
  family_name: 'Delegate',
  email: 'nora@esn.example',
  email_verified: true,
};

/** Answers the token request and the profile request, and remembers what was sent. */
function setUp(answers: { token?: Response; profile?: unknown } = {}) {
  const requests: { url: string; init: RequestInit | undefined }[] = [];
  const provider = new OAuthProvider({
    oauthUrl: 'https://accounts.example.org/oauth/',
    clientId: 'client',
    clientSecret: 'very-secret',
    fetchFn: async (input, init) => {
      requests.push({ url: String(input), init });
      if (String(input).endsWith('/token')) {
        return answers.token ?? Response.json({ access_token: 'access' });
      }
      return Response.json(answers.profile ?? PROFILE);
    },
  });
  const { url, attempt } = provider.startLogin(CALLBACK);
  const finish = (params: Record<string, string> = {}) =>
    provider.finishLogin(
      new URLSearchParams({ state: attempt.state, code: 'the-code', ...params }),
      attempt,
      CALLBACK,
    );
  return { provider, requests, authorizeUrl: new URL(url), attempt, finish };
}

describe('OAuthProvider', () => {
  it('starts every login with a new state and PKCE challenge, and no secrets in the address', () => {
    const first = setUp();
    const second = setUp();

    expect(first.authorizeUrl.origin + first.authorizeUrl.pathname).toBe(
      'https://accounts.example.org/oauth/authorize',
    );
    const params = first.authorizeUrl.searchParams;
    expect(params.get('response_type')).toBe('code');
    expect(params.get('redirect_uri')).toBe(CALLBACK);
    expect(params.get('scope')).toBe('oauth2_access_to_profile_information');
    expect(params.get('code_challenge_method')).toBe('S256');
    expect(first.authorizeUrl.toString()).not.toContain('very-secret');
    expect(first.authorizeUrl.toString()).not.toContain(first.attempt.codeVerifier);
    expect(first.attempt.state).not.toBe(second.attempt.state);
    expect(first.attempt.codeVerifier).not.toBe(second.attempt.codeVerifier);
  });

  it('exchanges the code with the verifier and the secret, and refuses redirects', async () => {
    const { finish, requests, attempt } = setUp();
    const identity = await finish();

    const body = new URLSearchParams(String(requests[0]?.init?.body));
    expect(Object.fromEntries(body)).toEqual({
      grant_type: 'authorization_code',
      code: 'the-code',
      redirect_uri: CALLBACK,
      client_id: 'client',
      client_secret: 'very-secret',
      code_verifier: attempt.codeVerifier,
    });
    expect(requests[1]?.url).toBe('https://accounts.example.org/oauth/v2/userinfo');
    expect(requests[1]?.init?.headers).toMatchObject({ Authorization: 'Bearer access' });
    expect(requests.map(({ init }) => init?.redirect)).toEqual(['error', 'error']);
    expect(identity).toMatchObject({ subject: '4711', username: 'nora.delegate', roles: [] });
  });

  it('asks ESN Accounts nothing when the state is missing, wrong or from another browser', async () => {
    const { provider, requests, attempt, finish } = setUp();
    const failure = { status: 401, code: 'OAUTH_FAILED' };

    await expect(finish({ state: 'x'.repeat(43) })).rejects.toMatchObject(failure);
    await expect(finish({ state: '' })).rejects.toMatchObject(failure);
    const params = new URLSearchParams({ code: 'c', state: attempt.state });
    await expect(provider.finishLogin(params, null, CALLBACK)).rejects.toMatchObject(failure);
    await expect(finish({ error: 'access_denied' })).rejects.toMatchObject(failure);
    await expect(finish({ code: '' })).rejects.toMatchObject(failure);
    expect(requests).toEqual([]);
  });

  it.each([
    ['a refused code', Response.json({ error: 'invalid_grant' }, { status: 400 }), 401],
    ['an outage', new Response('oops', { status: 503 }), 502],
    ['an answer that is not JSON', new Response('<html>'), 502],
    ['an answer without a token', Response.json({ token_type: 'Bearer' }), 502],
  ])('fails safely after %s', async (_name, token, status) => {
    await expect(setUp({ token }).finish()).rejects.toMatchObject({ status });
  });

  it('names a standard error code for the log, but no other text of the server', async () => {
    const known = Response.json({ error: 'invalid_client' }, { status: 401 });
    await expect(setUp({ token: known }).finish()).rejects.toThrow('invalid_client');
    const other = Response.json({ error: 'Secret very-secret is wrong' }, { status: 401 });
    await expect(setUp({ token: other }).finish()).rejects.toThrow(/HTTP 401$/);
  });

  it('collects roles from both forms without translating them', async () => {
    const { finish } = setUp({
      profile: {
        ...PROFILE,
        sub: 4711,
        groups: { 8: 'COMMITTEE:itcom-chair', 42: 'NATIONAL_ORGANISATION:president', 43: 5 },
        detailed_groups: [
          { label: 'IT', roles: [{ role: 'COMMITTEE:itcom-chair' }, { label: 'No name' }] },
          { label: 'One', roles: { role: 'SECTION:member' } },
          { label: 'Broken' },
        ],
      },
    });
    const identity = await finish();
    expect(identity.subject).toBe('4711');
    expect(identity.roles).toEqual([
      'COMMITTEE:itcom-chair',
      'NATIONAL_ORGANISATION:president',
      'SECTION:member',
    ]);
  });

  it.each([
    ['no ID', { sub: undefined }],
    ['no username', { preferred_username: undefined, nickname: 'admin', name: 'admin' }],
    ['the username of an account of the app itself', { preferred_username: '#former-member' }],
  ])('refuses a profile with %s', async (_name, change) => {
    await expect(setUp({ profile: { ...PROFILE, ...change } }).finish()).rejects.toMatchObject({
      code: 'OAUTH_UNAVAILABLE',
    });
  });

  it.each([
    ['is not confirmed', { email_verified: false }],
    ['may not be confirmed', { email_verified: undefined }],
    ['is missing', { email: undefined }],
  ])('refuses a profile whose e-mail address %s', async (_name, change) => {
    await expect(setUp({ profile: { ...PROFILE, ...change } }).finish()).rejects.toMatchObject({
      status: 403,
      code: 'OAUTH_EMAIL_UNVERIFIED',
    });
  });
});
