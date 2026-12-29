import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { ApiClient } from './api-client.js';
import { e2eEnv } from './env.js';

export interface AuthUserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  appRoles: string[];
  sectionCode: string | null;
  section: string | null;
  country: string | null;
  origin: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  isDashboardManager: boolean;
  isOpportunitiesManager: boolean;
  isBanned: boolean;
  emailNotificationsEnabled: boolean;
  preferredLocale: string | null;
}

export interface CasLoginResult {
  readonly status: number;
  readonly location: string | undefined;
  readonly setCookieHeaders: string[];
  readonly ticket: string;
  readonly body: unknown;
}

/**
 * Interactive browser login through the real CAS redirect -> Fake CAS -> CAS callback flow.
 */
export async function loginViaCasUI(
  page: Page,
  username: string,
  options?: { returnTo?: string; expectRestricted?: boolean },
): Promise<void> {
  const authPath = options?.returnTo
    ? `/auth?returnTo=${encodeURIComponent(options.returnTo)}`
    : '/auth';
  await page.goto(`${e2eEnv.baseUrl}${authPath}`);

  const casLink = page.locator('a[href*="/auth/cas/login"]');
  await expect(casLink).toBeVisible();
  await casLink.click();

  await page.waitForURL((url) => url.origin === new URL(e2eEnv.fakeCasUrl).origin);

  const normalized = username.toLowerCase();
  const userButton = page.locator(`[data-testid="fake-cas-user-${normalized}"]`);
  if ((await userButton.count()) > 0 && username === normalized) {
    await userButton.click();
  } else {
    await page.locator('#custom-username').fill(username);
    await page.getByRole('button', { name: /^sign in$/i }).click();
  }

  if (options?.expectRestricted) {
    await page.waitForURL((url) => url.pathname.startsWith('/auth'));
    return;
  }

  await page.waitForURL(
    (url) => url.origin === new URL(e2eEnv.baseUrl).origin && !url.pathname.startsWith('/auth'),
  );
}

/**
 * Fast browser login for non-auth E2E specs: authenticates via DevProvider HTTP API and injects
 * the `ga_session` cookie directly into the browser context, avoiding 3-hop CAS UI redirects.
 * The page stays empty until you open one: pass `navigateTo` or call `page.goto`.
 */
/** Through the menu behind your name, which is on every page. */
export async function signOut(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Your account:/ }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
}

export async function loginAs(
  page: Page,
  username: string,
  options?: { navigateTo?: string },
): Promise<void> {
  const res = await fetch(`${e2eEnv.apiUrl}/api/v1/auth/dev/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: username.toLowerCase() }),
  });
  if (res.status !== 200) {
    const text = await res.text();
    throw new Error(`Dev login failed for "${username}" (HTTP ${res.status}): ${text}`);
  }
  const setCookies = res.headers.getSetCookie();
  const sessionHeader = setCookies.find((h) => h.startsWith('ga_session='));
  const value = sessionHeader?.split(';')[0]?.slice('ga_session='.length);
  if (!value) {
    throw new Error(`Dev login for "${username}" did not return a ga_session cookie`);
  }
  await page.context().addCookies([
    {
      name: 'ga_session',
      value,
      url: e2eEnv.baseUrl,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  if (options?.navigateTo) {
    await page.goto(`${e2eEnv.baseUrl}${options.navigateTo}`);
  }
}

/**
 * Obtains a single-use Fake CAS service ticket for a given username and service callback URL.
 */
export async function issueFakeCasTicket(
  username: string,
  serviceUrl = `${e2eEnv.apiUrl}/api/v1/auth/cas/callback`,
): Promise<string> {
  const url = `${e2eEnv.fakeCasUrl}/login?service=${encodeURIComponent(serviceUrl)}&user=${encodeURIComponent(username)}`;
  const res = await fetch(url, { redirect: 'manual' });
  const location = res.headers.get('location');
  if (res.status !== 302 || !location) {
    const bodyText = await res.text();
    throw new Error(
      `Fake CAS failed to issue ticket for "${username}" (HTTP ${res.status}): ${bodyText}`,
    );
  }
  const parsed = new URL(location);
  const ticket = parsed.searchParams.get('ticket');
  if (!ticket) {
    throw new Error(`Fake CAS redirect missing ticket query parameter: ${location}`);
  }
  return ticket;
}

/**
 * Programmatic 3-step Fake CAS ticket exchange into the provided ApiClient's cookie jar.
 */
export async function loginApiViaCas(
  client: ApiClient,
  username: string,
  options?: { returnTo?: string; acceptJson?: boolean },
): Promise<CasLoginResult> {
  const loginQuery = options?.returnTo
    ? `/api/v1/auth/cas/login?returnTo=${encodeURIComponent(options.returnTo)}`
    : '/api/v1/auth/cas/login';

  const initRes = await client.get(loginQuery, { maxRedirects: 0 });
  if (initRes.status !== 302 || !initRes.headers.location) {
    throw new Error(
      `Expected 302 from ${loginQuery}, received HTTP ${initRes.status}: ${initRes.rawText}`,
    );
  }

  const casRedirect = new URL(initRes.headers.location);
  const serviceUrl = casRedirect.searchParams.get('service');
  if (!serviceUrl) {
    throw new Error(`CAS login redirect missing service parameter: ${initRes.headers.location}`);
  }

  const ticket = await issueFakeCasTicket(username, serviceUrl);

  const callbackUrl = new URL(serviceUrl);
  callbackUrl.searchParams.set('ticket', ticket);
  const callbackPath = `${callbackUrl.pathname}${callbackUrl.search}`;

  const cbRes = await client.get(callbackPath, {
    maxRedirects: 0,
    headers: options?.acceptJson ? { Accept: 'application/json' } : undefined,
  });

  return {
    status: cbRes.status,
    location: cbRes.headers.location,
    setCookieHeaders: cbRes.setCookieHeaders,
    ticket,
    body: cbRes.body,
  };
}

/**
 * Programmatic DevProvider login into an ApiClient's cookie jar.
 */
export async function loginApiViaDev(
  client: ApiClient,
  userId: string,
): Promise<{ status: number; user?: AuthUserDto; rawText: string; setCookieHeaders: string[] }> {
  const res = await client.post<AuthUserDto>('/api/v1/auth/dev/login', { userId });
  return {
    status: res.status,
    user: res.ok ? res.body : undefined,
    rawText: res.rawText,
    setCookieHeaders: res.setCookieHeaders,
  };
}

/**
 * Creates a fresh isolated ApiClient authenticated via DevProvider (fast) or Fake CAS.
 */
export async function createAuthenticatedClient(
  username: string,
  method: 'dev' | 'cas' = 'dev',
): Promise<ApiClient> {
  const client = await ApiClient.create();
  if (method === 'cas') {
    const res = await loginApiViaCas(client, username);
    if (res.status !== 302 || !res.setCookieHeaders.some((h) => h.startsWith('ga_session='))) {
      await client.dispose();
      throw new Error(
        `CAS login failed for "${username}": HTTP ${res.status}, location=${res.location ?? 'none'}`,
      );
    }
  } else {
    const res = await loginApiViaDev(client, username);
    if (res.status !== 200) {
      await client.dispose();
      throw new Error(`Dev login failed for "${username}": HTTP ${res.status} ${res.rawText}`);
    }
  }
  return client;
}
