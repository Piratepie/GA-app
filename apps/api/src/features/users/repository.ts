import type { UpdatePreferencesInput, UserSummaryDto } from '@ga-app/shared';
import { removeMemberFromActivityLog } from '../../core/activity/index.js';
import {
  ensureFormerMember,
  FORMER_MEMBER_ID,
  toUserSummary,
  USER_SUMMARY_SELECT,
} from '../../core/db/users.js';
import { findTeamAdministrators } from '../../core/permissions/index.js';
import type { StorageAdapter } from '../../core/storage/index.js';
import type { Prisma, PrismaClient, User } from '../../generated/prisma/client.js';

const MAX_RESULTS = 20;

export class UsersRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly storage: StorageAdapter,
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
    let privateFiles: Array<{ id: string; storageKey: string }> = [];
    const result = await this.prisma.$transaction(async (tx) => {
      // Locked, so that nothing new can be posted under this name halfway.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE`;
      const member = await tx.user.findUnique({ where: { id } });
      if (!member) return 'not-found';
      if (member.isAdmin || (await findTeamAdministrators(tx)).includes(id)) return 'is-admin';
      if (onlyIf && !(await tx.user.findFirst({ where: { AND: [{ id }, onlyIf] } }))) {
        return 'not-found';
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
      // Such as a CV. The signed letter of a delegation belongs to the National Organisation.
      privateFiles = await tx.mediaFile.findMany({
        where: { ownerUserId: id, kind: 'PRIVATE_ATTACHMENT', delegations: { none: {} } },
        select: { id: true, storageKey: true },
      });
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
      return 'removed';
    });
    if (result === 'removed') await this.deletePrivateFiles(privateFiles);
    return result;
  }

  /** What cannot be deleted now belongs to nobody any more, and the nightly clean-up tries again. */
  private async deletePrivateFiles(
    files: ReadonlyArray<{ id: string; storageKey: string }>,
  ): Promise<void> {
    await Promise.allSettled(
      files.map(async ({ id, storageKey }) => {
        await this.storage.delete(storageKey);
        await this.prisma.mediaFile.delete({ where: { id } });
      }),
    );
  }
}
