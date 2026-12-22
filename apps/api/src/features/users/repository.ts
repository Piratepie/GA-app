import type { UpdatePreferencesInput, UserSummaryDto } from '@ga-app/shared';
import { toUserSummary, USER_SUMMARY_SELECT } from '../../core/db/users.js';
import type { PrismaClient, User } from '../../generated/prisma/client.js';

const MAX_RESULTS = 20;

export class UsersRepository {
  constructor(private readonly prisma: PrismaClient) {}

  updatePreferences(id: string, input: UpdatePreferencesInput): Promise<User> {
    return this.prisma.user.update({ where: { id }, data: input });
  }

  /** Every word has to match the username, name, section or country. */
  async search(words: readonly string[]): Promise<UserSummaryDto[]> {
    const users = await this.prisma.user.findMany({
      where: {
        AND: words.map((word) => {
          const contains = { contains: word, mode: 'insensitive' as const };
          return {
            OR: [
              { id: contains },
              { firstName: contains },
              { lastName: contains },
              { section: contains },
              { country: contains },
            ],
          };
        }),
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { id: 'asc' }],
      take: MAX_RESULTS,
      select: USER_SUMMARY_SELECT,
    });
    return users.map(toUserSummary);
  }
}
