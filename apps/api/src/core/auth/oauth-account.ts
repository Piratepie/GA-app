import type { PrismaClient } from '../../generated/prisma/client.js';
import { forbidden } from '../errors.js';
import type { OAuthIdentity } from './oauth-provider.js';
import type { AuthenticatedProfile } from './provider.js';

const conflict = (message: string) => forbidden('OAUTH_ACCOUNT_CONFLICT', message);

/**
 * Finds out which account in the app belongs to somebody who signed in with OAuth.
 *
 * 1. The account that is already linked to them. This also works after a new username or address.
 * 2. Otherwise the account with their username, as the CAS login uses it. Accounts with personal
 *    data must also have the same e-mail address, so that a username alone never opens them.
 *    Placeholders, which administrators make by typing a username, have no address to compare.
 * 3. Otherwise a new account.
 *
 * OAuth does not tell somebody's section and country. What CAS said earlier stays; we never guess.
 */
export async function matchOAuthAccount(
  prisma: PrismaClient,
  identity: OAuthIdentity,
): Promise<AuthenticatedProfile> {
  const linked = await prisma.user.findUnique({ where: { oauthSubject: identity.subject } });
  const account =
    linked ?? (await prisma.user.findUnique({ where: { id: identity.username } })) ?? null;

  if (account && !linked) {
    if (account.oauthSubject !== null) {
      throw conflict('The account with this username belongs to another person in ESN Accounts');
    }
    const isPlaceholder = account.email === '' && account.lastLoginAt === null;
    if (!isPlaceholder && account.email.toLowerCase() !== identity.email.toLowerCase()) {
      throw conflict('The account with this username has another e-mail address');
    }
  }

  return {
    userId: account?.id ?? identity.username,
    oauthSubject: identity.subject,
    email: identity.email,
    firstName: identity.firstName,
    lastName: identity.lastName,
    roles: identity.roles,
    sectionCode: account?.sectionCode ?? '',
    section: account?.section ?? '',
    country: account?.country ?? '',
    avatarUrl: identity.avatarUrl,
  };
}
