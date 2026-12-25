import type { UpdatePreferencesInput, UserSummaryDto } from '@ga-app/shared';
import { removeMemberFromActivityLog } from '../../core/activity/index.js';
import {
  ensureFormerMember,
  FORMER_MEMBER_ID,
  toUserSummary,
  USER_SUMMARY_SELECT,
} from '../../core/db/users.js';
import type { StorageAdapter } from '../../core/storage/index.js';
import type { Prisma, PrismaClient, User } from '../../generated/prisma/client.js';

const MAX_RESULTS = 20;

export class UsersRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly storage?: StorageAdapter,
  ) {}

  updatePreferences(id: string, input: UpdatePreferencesInput): Promise<User> {
    return this.prisma.user.update({ where: { id }, data: input });
  }

  /** Every word has to match the username, name, section or country. */
  async search(words: readonly string[]): Promise<UserSummaryDto[]> {
    const users = await this.prisma.user.findMany({
      where: {
        id: { not: FORMER_MEMBER_ID },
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

  /**
   * Deletes a member and everything that identifies them. Questions, answers and messages stay
   * readable for the others under the name "Former member"; votes stay counted. Upvotes, reports,
   * drafts, badges, sessions and roles are deleted by the database together with the account.
   * `onlyIf` is checked once more behind the lock, for somebody who signs in at that moment.
   */
  async removeMember(
    id: string,
    onlyIf?: Prisma.UserWhereInput,
  ): Promise<'removed' | 'not-found' | 'is-admin'> {
    if (id === FORMER_MEMBER_ID) return 'not-found';
    const result = await this.prisma.$transaction(async (tx) => {
      // Locked, so that nothing new can be posted under this name halfway.
      const [member] = await tx.$queryRaw<Array<{ is_admin: boolean }>>`
        SELECT is_admin FROM users WHERE id = ${id} FOR UPDATE`;
      if (!member) return { status: 'not-found' as const, keysToDelete: [] as string[] };
      if (member.is_admin) return { status: 'is-admin' as const, keysToDelete: [] as string[] };
      if (onlyIf && !(await tx.user.findFirst({ where: { AND: [{ id }, onlyIf] } }))) {
        return { status: 'not-found' as const, keysToDelete: [] as string[] };
      }

      await ensureFormerMember(tx);
      const byMember = { where: { authorUserId: id }, data: { authorUserId: FORMER_MEMBER_ID } };
      await tx.question.updateMany(byMember);
      await tx.answer.updateMany(byMember);
      await tx.liveMessage.updateMany(byMember);
      await tx.proposal.updateMany({
        where: { submittedById: id },
        data: { submittedById: FORMER_MEMBER_ID },
      });
      await tx.application.deleteMany({ where: { userId: id } });
      // Erase personal private uploads (e.g. CVs) immediately; keep signed delegation letters.
      const privateFiles = await tx.mediaFile.findMany({
        where: {
          ownerUserId: id,
          kind: 'PRIVATE_ATTACHMENT',
          delegations: { none: {} },
        },
        select: { id: true, storageKey: true, thumbnailKey: true },
      });
      if (privateFiles.length > 0) {
        await tx.mediaFile.deleteMany({
          where: { id: { in: privateFiles.map((file) => file.id) } },
        });
      }
      await tx.topicSubject.updateMany({
        where: { userId: id },
        data: { userId: null, externalId: FORMER_MEMBER_ID, email: null, avatarUrl: null },
      });
      await tx.votingTicket.updateMany({
        where: { holderUserId: id },
        data: { holderUserId: null, holderEmail: null, ipAddress: null, userAgent: null },
      });
      // The reason somebody else took over the seat can be personal too.
      await tx.ticketHolderChange.updateMany({
        where: { OR: [{ previousHolderUserId: id }, { newHolderUserId: id }] },
        data: { reason: null },
      });
      await tx.ticketHolderChange.updateMany({
        where: { previousHolderUserId: id },
        data: { previousHolderUserId: FORMER_MEMBER_ID },
      });
      await tx.ticketHolderChange.updateMany({
        where: { newHolderUserId: id },
        data: { newHolderUserId: FORMER_MEMBER_ID },
      });
      await tx.ticketHolderChange.updateMany({
        where: { changedByUserId: id },
        data: { changedByUserId: FORMER_MEMBER_ID },
      });
      await removeMemberFromActivityLog(tx, id);
      await tx.user.delete({ where: { id } });
      return {
        status: 'removed' as const,
        keysToDelete: privateFiles.flatMap((file) =>
          file.thumbnailKey ? [file.storageKey, file.thumbnailKey] : [file.storageKey],
        ),
      };
    });

    if (result.status === 'removed' && this.storage) {
      for (const key of result.keysToDelete) {
        await this.storage.delete(key).catch((err: unknown) => {
          if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') throw err;
        });
      }
    }

    return result.status;
  }
}
