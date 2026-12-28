import { findCurrentEvent } from '../../core/current-event.js';
import { ensureAppConfiguration } from '../../core/db/app-configuration.js';
import { FORMER_MEMBER_ID, USER_SUMMARY_SELECT } from '../../core/db/users.js';
import type {
  AppConfiguration,
  GaEvent,
  NationalOrganisation,
  Prisma,
  PrismaClient,
} from '../../generated/prisma/client.js';

const PERSON = { select: USER_SUMMARY_SELECT } as const;

const INCLUDE = {
  organisation: true,
  proxyOrganisation: true,
  delegates: { include: { user: PERSON }, orderBy: { userId: 'asc' } },
  votingDelegate: PERSON,
  proxyPerson: PERSON,
  submittedBy: PERSON,
  signedBy: PERSON,
  document: { select: { id: true, originalName: true, ownerUserId: true } },
} satisfies Prisma.DelegationInclude;

export type DelegationRow = Prisma.DelegationGetPayload<{ include: typeof INCLUDE }>;
export type Tx = Prisma.TransactionClient;

type Values = Omit<
  Prisma.DelegationUncheckedCreateInput,
  'id' | 'eventId' | 'organisationId' | 'delegates' | 'updatedAt'
>;

export class DelegationsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  getConfiguration(): Promise<AppConfiguration> {
    return ensureAppConfiguration(this.prisma);
  }

  findEvent(id: string): Promise<GaEvent | null> {
    return this.prisma.gaEvent.findUnique({ where: { id } });
  }

  findCurrentEvent(): Promise<GaEvent | null> {
    return findCurrentEvent(this.prisma);
  }

  listVotingOrganisations(): Promise<NationalOrganisation[]> {
    return this.prisma.nationalOrganisation.findMany({
      where: { hasVotingRight: true },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * One change at a time per event, so that two organisations cannot give the last free proxy of
   * the same person at once.
   */
  withLockedEvent<T>(eventId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ga_events WHERE id = ${eventId} FOR UPDATE`;
      return fn(tx);
    });
  }

  list(eventId: string, tx: Tx = this.prisma): Promise<DelegationRow[]> {
    return tx.delegation.findMany({
      where: { eventId },
      include: INCLUDE,
      orderBy: { organisation: { name: 'asc' } },
    });
  }

  find(id: string): Promise<DelegationRow | null> {
    return this.prisma.delegation.findUnique({ where: { id }, include: INCLUDE });
  }

  async save(
    tx: Tx,
    key: { eventId: string; organisationId: string },
    values: Values,
    delegateIds: readonly string[],
  ): Promise<string> {
    const { id } = await tx.delegation.upsert({
      where: { eventId_organisationId: key },
      create: { ...key, ...values },
      update: values,
    });
    await tx.delegationMember.deleteMany({ where: { delegationId: id } });
    await tx.delegationMember.createMany({
      data: delegateIds.map((userId) => ({ delegationId: id, userId })),
    });
    return id;
  }

  async update(tx: Tx, id: string, data: Prisma.DelegationUncheckedUpdateInput): Promise<void> {
    await tx.delegation.update({ where: { id }, data });
  }

  /** Adds the letter that the app made to the registration. */
  async sign(
    tx: Tx,
    id: string,
    letter: Prisma.MediaFileUncheckedCreateInput & { id: string },
    signedById: string,
    signedAt: Date,
  ): Promise<void> {
    await tx.mediaFile.create({ data: letter });
    await this.update(tx, id, { documentId: letter.id, signedById, signedAt });
  }

  async delete(id: string): Promise<boolean> {
    return (await this.prisma.delegation.deleteMany({ where: { id } })).count > 0;
  }

  /** Everybody who has signed in at least once, because a voter needs an account. */
  searchPeople(words: readonly string[], limit: number) {
    return this.prisma.user.findMany({
      where: {
        id: { not: FORMER_MEMBER_ID },
        lastLoginAt: { not: null },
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
      select: USER_SUMMARY_SELECT,
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }

  findPeople(ids: readonly string[]) {
    return this.prisma.user.findMany({
      where: { id: { in: [...ids] } },
      select: { ...USER_SUMMARY_SELECT, roles: true },
    });
  }

  async ownsPrivateFile(id: string, ownerUserId: string): Promise<boolean> {
    const where = { id, ownerUserId, kind: 'PRIVATE_ATTACHMENT' as const };
    return (await this.prisma.mediaFile.count({ where })) > 0;
  }

  findAddress(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        firstName: true,
        preferredLocale: true,
        emailNotificationsEnabled: true,
      },
    });
  }
}
