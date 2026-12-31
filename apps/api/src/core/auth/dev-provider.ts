import type { UserListItem } from '@ga-app/shared';
import type { Env } from '../../env.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { notFound } from '../errors.js';
import type { AuthenticatedProfile } from './provider.js';

export class DevProvider {
  readonly name = 'dev';

  constructor(env: Env) {
    if (env.NODE_ENV === 'production') {
      throw new Error('SECURITY VIOLATION: DevProvider cannot be instantiated in production.');
    }
  }

  async listSeedUsers(prisma: PrismaClient): Promise<UserListItem[]> {
    const users = await prisma.user.findMany({
      orderBy: [{ isAdmin: 'desc' }, { id: 'asc' }],
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        country: true,
        section: true,
        isAdmin: true,
        bannedAt: true,
      },
    });
    return users.map(({ bannedAt, ...user }) => ({ ...user, isBanned: bannedAt !== null }));
  }

  async resolveUserProfile(prisma: PrismaClient, userId: string): Promise<AuthenticatedProfile> {
    const normalized = userId.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { id: normalized } });
    if (!user) {
      throw notFound('USER_NOT_FOUND', `Development user "${normalized}" not found`);
    }
    return {
      userId: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      roles: user.roles,
      sectionCode: user.sectionCode,
      section: user.section,
      country: user.country,
      avatarUrl: user.avatarUrl,
    };
  }
}
