import type { UserSummaryDto } from '@ga-app/shared';
import { FORMER_MEMBER_ID } from '@ga-app/shared';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';

/**
 * Creates placeholder rows for ESN usernames that have not signed in yet, so they can already be
 * assigned to a role or a seat. The first CAS login fills in the real profile.
 */
export async function ensureUserStubs(
  db: PrismaClient | Prisma.TransactionClient,
  userIds: readonly string[],
): Promise<void> {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return;
  await db.user.createMany({
    data: unique.map((id) => ({
      id,
      email: '',
      firstName: id,
      lastName: '',
      roles: [],
      sectionCode: '',
      section: '',
      country: '',
    })),
    skipDuplicates: true,
  });
}

/**
 * For people who never signed in: the name that somebody of the team typed. ESN Accounts gives the
 * real one at the first sign-in, and from then on nobody else can change it.
 */
export async function nameUserStubs(
  db: PrismaClient | Prisma.TransactionClient,
  names: ReadonlyMap<string, string>,
): Promise<void> {
  for (const [id, name] of names) {
    const [firstName = '', ...others] = name.trim().split(/\s+/);
    if (!firstName) continue;
    await db.user.updateMany({
      where: { id, lastLoginAt: null, sectionCode: '', section: '', country: '' },
      data: { firstName, lastName: others.join(' ') },
    });
  }
}

/**
 * Takes over the posts of members whose data was removed, and old anonymous messages. "#" cannot occur in an ESN username, so
 * nobody can ever sign in as this account.
 */
export { FORMER_MEMBER_ID };

/** Before something is moved to the former member, because a new installation has none yet. */
export async function ensureFormerMember(db: Pick<PrismaClient, 'user'>): Promise<void> {
  await db.user.createMany({
    data: [{ id: FORMER_MEMBER_ID, email: '', firstName: 'Former', lastName: 'member' }],
    skipDuplicates: true,
  });
}

export const USER_SUMMARY_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  section: true,
  country: true,
  avatarUrl: true,
} as const satisfies Prisma.UserSelect;

export type UserSummaryRow = Prisma.UserGetPayload<{ select: typeof USER_SUMMARY_SELECT }>;

export function fullName(user: { firstName: string; lastName: string }): string {
  return `${user.firstName} ${user.lastName}`.trim();
}

export function toUserSummary(user: UserSummaryRow): UserSummaryDto {
  return {
    id: user.id,
    name: fullName(user) || user.id,
    section: user.section,
    country: user.country,
    avatarUrl: user.avatarUrl,
  };
}
