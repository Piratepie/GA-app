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
