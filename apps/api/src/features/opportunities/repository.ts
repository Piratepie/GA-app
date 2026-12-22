import type { PaginationQuery } from '@ga-app/shared';
import { ATTACHMENT_INCLUDE } from '../../core/attachments.js';
import { searchCondition } from '../../core/db/search.js';
import { USER_SUMMARY_SELECT } from '../../core/db/users.js';
import { paginate } from '../../core/pagination.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';

const opportunityInclude = (viewerId: string) =>
  ({
    managers: { where: { userId: viewerId }, select: { userId: true } },
    applications: { where: { userId: viewerId }, select: { status: true } },
    _count: { select: { applications: true } },
  }) satisfies Prisma.OpportunityInclude;

const APPLICATION_INCLUDE = {
  applicant: { select: USER_SUMMARY_SELECT },
  attachments: {
    include: { mediaFile: { select: { originalName: true } } },
    orderBy: { expectedAttachmentName: 'asc' },
  },
} satisfies Prisma.ApplicationInclude;

export type OpportunityRow = Prisma.OpportunityGetPayload<{
  include: ReturnType<typeof opportunityInclude>;
}>;
export type ApplicationRow = Prisma.ApplicationGetPayload<{ include: typeof APPLICATION_INCLUDE }>;

export interface ApplicationFiles {
  expectedAttachmentName: string;
  mediaFileId: string;
}

export class OpportunitiesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async searchIds(search: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "opportunities" WHERE ${searchCondition(Prisma.sql`"name"`, search)}`;
    return rows.map((row) => row.id);
  }

  async list(
    where: Prisma.OpportunityWhereInput,
    page: PaginationQuery,
    viewerId: string,
  ): Promise<{ rows: OpportunityRow[]; total: number }> {
    const [rows, total] = await Promise.all([
      this.prisma.opportunity.findMany({
        where,
        include: opportunityInclude(viewerId),
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...paginate(page),
      }),
      this.prisma.opportunity.count({ where }),
    ]);
    return { rows, total };
  }

  async archivedYears(where: Prisma.OpportunityWhereInput): Promise<number[]> {
    const rows = await this.prisma.opportunity.findMany({
      where: { ...where, archivedAt: { not: null } },
      select: { yearOfCreation: true },
      distinct: ['yearOfCreation'],
      orderBy: { yearOfCreation: 'desc' },
    });
    return rows.map((row) => row.yearOfCreation);
  }

  find(id: string, viewerId: string): Promise<OpportunityRow | null> {
    return this.prisma.opportunity.findUnique({
      where: { id },
      include: opportunityInclude(viewerId),
    });
  }

  findDetails(id: string) {
    return this.prisma.opportunity.findUniqueOrThrow({
      where: { id },
      select: {
        attachments: { include: ATTACHMENT_INCLUDE, orderBy: { sortOrder: 'asc' } },
        managers: {
          include: { user: { select: USER_SUMMARY_SELECT } },
          orderBy: { userId: 'asc' },
        },
      },
    });
  }

  async create(data: Prisma.OpportunityCreateInput): Promise<string> {
    return (await this.prisma.opportunity.create({ data, select: { id: true } })).id;
  }

  async update(id: string, data: Prisma.OpportunityUpdateInput): Promise<void> {
    await this.prisma.opportunity.update({ where: { id }, data, select: { id: true } });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.opportunity.deleteMany({ where: { id } });
  }

  async closeExpired(now: Date): Promise<void> {
    await this.prisma.opportunity.updateMany({
      where: { willCloseAt: { lte: now }, closedAt: null, archivedAt: null },
      data: { closedAt: now },
    });
  }

  // --- Applications ----------------------------------------------------------------------------

  listApplications(where: Prisma.ApplicationWhereInput): Promise<ApplicationRow[]> {
    return this.prisma.application.findMany({
      where,
      include: APPLICATION_INCLUDE,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  findApplication(opportunityId: string, id: string): Promise<ApplicationRow | null> {
    return this.prisma.application.findFirst({
      where: { id, opportunityId },
      include: APPLICATION_INCLUDE,
    });
  }

  /** `null` when this user already applied. */
  async createApplication(data: {
    opportunityId: string;
    userId: string;
    motivation: string;
    files: ApplicationFiles[];
  }): Promise<ApplicationRow | null> {
    const { files, ...fields } = data;
    try {
      return await this.prisma.application.create({
        data: { ...fields, attachments: { create: files } },
        include: APPLICATION_INCLUDE,
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return null;
      throw err;
    }
  }

  /** Hands a rejected application in again; false when it was not rejected any more. */
  async resubmitApplication(
    id: string,
    motivation: string,
    files: ApplicationFiles[] | undefined,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.application.updateMany({
        where: { id, status: 'REJECTED' },
        data: { motivation, status: 'PENDING', rejectedAt: null, approvedAt: null },
      });
      if (count === 0) return false;
      if (files) {
        await tx.applicationAttachment.deleteMany({ where: { applicationId: id } });
        await tx.applicationAttachment.createMany({
          data: files.map((file) => ({ ...file, applicationId: id })),
        });
      }
      return true;
    });
  }

  async reviewApplication(
    id: string,
    data: Prisma.ApplicationUncheckedUpdateManyInput,
  ): Promise<boolean> {
    const { count } = await this.prisma.application.updateMany({
      where: { id, promotedTopicId: null },
      data,
    });
    return count > 0;
  }

  async deleteApplication(id: string): Promise<boolean> {
    const { count } = await this.prisma.application.deleteMany({
      where: { id, status: { not: 'APPROVED' } },
    });
    return count > 0;
  }

  countOwnPrivateFiles(ids: readonly string[], ownerUserId: string): Promise<number> {
    return this.prisma.mediaFile.count({
      where: { id: { in: [...ids] }, kind: 'PRIVATE_ATTACHMENT', ownerUserId },
    });
  }

  findContact(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, firstName: true },
    });
  }

  async getDefaultLocale(): Promise<string> {
    const config = await this.prisma.appConfiguration.findUnique({
      where: { id: 1 },
      select: { defaultLanguage: true },
    });
    return config?.defaultLanguage ?? 'en';
  }
}
