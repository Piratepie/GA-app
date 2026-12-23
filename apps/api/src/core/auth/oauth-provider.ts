import crypto from 'node:crypto';
import { z } from 'zod';
import type { Env } from '../../env.js';
import { badGateway, forbidden, unauthorized } from '../errors.js';

/**
 * The OAuth 2.0 login of ESN Accounts: authorization code with PKCE.
 *
 * ESN Accounts has no public documentation for this. The addresses, the scope and the shape of the
 * answers come from ESNscope by ESN Hungary (https://github.com/ESN-Hungary/esnscope), used with
 * their permission. See NOTICE.md.
 */
const SCOPE = 'oauth2_access_to_profile_information';

export interface OAuthProviderConfig {
  oauthUrl: string;
  clientId: string;
  clientSecret: string;
  fetchFn?: typeof fetch;
}

/** What the browser keeps while somebody is at ESN Accounts, to recognise them when they return. */
export interface OAuthAttempt {
  state: string;
  codeVerifier: string;
}

export interface OAuthIdentity {
  /** Never changes, unlike the username. */
  subject: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  avatarUrl: string | null;
}

const optionalText = z.string().trim().catch('');

const TokenResponseSchema = z.object({ access_token: z.string().min(1) });

const DetailedRoleSchema = z.object({ role: optionalText });

const UserInfoSchema = z.object({
  sub: z.union([z.string().trim().min(1).max(255), z.number().int().transform(String)]),
  // "#" marks accounts of the app itself, such as the one that takes over posts of former members
  preferred_username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[^#\p{Cc}]{1,255}$/u),
  email: optionalText,
  email_verified: z.boolean().catch(false),
  name: optionalText,
  given_name: optionalText,
  family_name: optionalText,
  picture: optionalText,
  groups: z.record(z.string(), optionalText).catch({}),
  // The older form. A group can have one role or a list of them
  detailed_groups: z
    .array(
      z
        .object({
          roles: z.union([
            z.array(DetailedRoleSchema),
            DetailedRoleSchema.transform((role) => [role]),
          ]),
        })
        .catch({ roles: [] }),
    )
    .catch([]),
});

const randomValue = (bytes: number) => crypto.randomBytes(bytes).toString('base64url');

function isSame(left: string, right: string): boolean {
  const [a, b] = [Buffer.from(left), Buffer.from(right)];
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const failed = (message: string) => unauthorized('OAUTH_FAILED', message);
const unavailable = (message: string) => badGateway('OAUTH_UNAVAILABLE', message);

export class OAuthProvider {
  private readonly baseUrl: string;
  private readonly config: OAuthProviderConfig;
  private readonly fetchFn: typeof fetch;

  constructor(config: OAuthProviderConfig) {
    this.config = config;
    this.baseUrl = config.oauthUrl.replace(/\/+$/, '');
    this.fetchFn = config.fetchFn ?? fetch;
  }

  startLogin(callbackUrl: string): { url: string; attempt: OAuthAttempt } {
    const attempt = { state: randomValue(32), codeVerifier: randomValue(64) };
    const url = new URL(`${this.baseUrl}/authorize`);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: this.config.clientId,
      redirect_uri: callbackUrl,
      scope: SCOPE,
      state: attempt.state,
      code_challenge: crypto.hash('sha256', attempt.codeVerifier, 'base64url'),
      code_challenge_method: 'S256',
    }).toString();
    return { url: url.toString(), attempt };
  }

  async finishLogin(
    params: URLSearchParams,
    attempt: OAuthAttempt | null,
    callbackUrl: string,
  ): Promise<OAuthIdentity> {
    // First of all: is this the browser that started? Otherwise a link could sign somebody in as
    // the person who sent it.
    if (!attempt || !isSame(params.get('state') ?? '', attempt.state)) {
      throw failed('The login was not started in this browser, or took longer than ten minutes');
    }
    if (params.has('error')) {
      throw failed(`ESN Accounts refused the login${errorCode(params.get('error'))}`);
    }
    const code = params.get('code');
    if (!code) throw failed('ESN Accounts sent no authorization code');

    const accessToken = await this.exchangeCode(code, attempt.codeVerifier, callbackUrl);
    return this.fetchIdentity(accessToken);
  }

  private async exchangeCode(
    code: string,
    codeVerifier: string,
    callbackUrl: string,
  ): Promise<string> {
    const response = await this.request('/token', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: callbackUrl,
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        code_verifier: codeVerifier,
      }),
    });
    const body = await readJson(response);
    if (!response.ok) {
      const reason = z.object({ error: z.string() }).safeParse(body).data?.error;
      const message = `The token request got HTTP ${response.status}${errorCode(reason)}`;
      throw response.status >= 500 ? unavailable(message) : failed(message);
    }
    const token = TokenResponseSchema.safeParse(body);
    if (!token.success) throw unavailable('The token request got no access token');
    return token.data.access_token;
  }

  private async fetchIdentity(accessToken: string): Promise<OAuthIdentity> {
    const response = await this.request('/v2/userinfo', {
      headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) throw unavailable(`The profile request got HTTP ${response.status}`);

    const parsed = UserInfoSchema.safeParse(await readJson(response));
    if (!parsed.success) {
      const fields = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
      throw unavailable(`The profile lacks something the app needs: ${fields || 'everything'}`);
    }
    const info = parsed.data;
    // The app hands out voting seats by e-mail address, so it must really be theirs
    if (!info.email || !info.email_verified) {
      throw forbidden('OAUTH_EMAIL_UNVERIFIED', 'ESN Accounts did not confirm the e-mail address');
    }
    const roles = [
      ...Object.values(info.groups),
      ...info.detailed_groups.flatMap((group) => group.roles.map(({ role }) => role)),
    ].filter(Boolean);

    return {
      subject: info.sub,
      username: info.preferred_username,
      email: info.email,
      firstName: info.given_name || info.name || info.preferred_username,
      lastName: info.given_name ? info.family_name : '',
      roles: [...new Set(roles)],
      avatarUrl: info.picture || null,
    };
  }

  private async request(path: string, init: RequestInit): Promise<Response> {
    try {
      return await this.fetchFn(`${this.baseUrl}${path}`, {
        ...init,
        // Never carry the client secret or the token to another address
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw unavailable(`Unable to reach ESN Accounts at ${path}`);
    }
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** The standard codes, such as invalid_client, help whoever installs the app. Other text is left out. */
function errorCode(value: string | null | undefined): string {
  return value && /^[a-z_]{1,40}$/.test(value) ? `: ${value}` : '';
}

export function createOAuthProvider(env: Env): OAuthProvider | null {
  if (!env.OAUTH_CLIENT_ID || !env.OAUTH_CLIENT_SECRET) return null;
  return new OAuthProvider({
    oauthUrl: env.OAUTH_URL,
    clientId: env.OAUTH_CLIENT_ID,
    clientSecret: env.OAUTH_CLIENT_SECRET,
  });
}
