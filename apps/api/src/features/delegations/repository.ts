import { findOwnOrganisation, type RoleMapping, resolveAppRoles } from '@ga-app/shared';
import { findCurrentEvent } from '../../core/current-event.js';
import { ensureAppConfiguration } from '../../core/db/app-configuration.js';
import { FORMER_MEMBER_ID, USER_SUMMARY_SELECT } from '../../core/db/users.js';
import { findAdministrators } from '../../core/permissions/administrators.js';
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
  proxyAnsweredBy: PERSON,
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

  listCoordinatedRegions(userId: string) {
    return this.prisma.region.findMany({
      where: { coordinators: { some: { userId } } },
      include: { organisations: true },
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

  /** Everybody who may register this organisation, in the same way as `withPermissions` works. */
  async findRepresentatives(
    organisation: NationalOrganisation,
    roleMapping: RoleMapping | undefined,
  ): Promise<string[]> {
    const [organisations, administrators, roles, people] = await Promise.all([
      this.listVotingOrganisations(),
      findAdministrators(this.prisma),
      this.prisma.permissionRole.findMany({
        where: { permissions: { hasSome: ['delegations.submit', 'delegations.manage'] } },
        select: { esnRoles: true, members: { select: { userId: true } } },
      }),
      this.prisma.user.findMany({
        where: {
          isBanned: false,
          lastLoginAt: { not: null },
          OR: [
            { sectionCode: { startsWith: organisation.code, mode: 'insensitive' } },
            { country: { equals: organisation.name, mode: 'insensitive' } },
          ],
        },
        select: { id: true, roles: true, sectionCode: true, country: true },
      }),
    ]);
    const members = new Set([
      ...administrators,
      ...roles.flatMap((role) => role.members.map(({ userId }) => userId)),
    ]);
    const esnRoles = new Set(roles.flatMap((role) => role.esnRoles));
    return people
      .filter((person) => findOwnOrganisation(person, organisations)?.id === organisation.id)
      .filter(
        (person) =>
          members.has(person.id) ||
          resolveAppRoles(person.roles, roleMapping).some((role) => esnRoles.has(role)),
      )
      .map((person) => person.id);
  }

  findAddresses(userIds: readonly string[]) {
    return this.prisma.user.findMany({
      where: { id: { in: [...userIds] }, email: { not: '' }, emailNotificationsEnabled: true },
      select: {
        email: true,
        firstName: true,
        preferredLocale: true,
      },
    });
  }
}
