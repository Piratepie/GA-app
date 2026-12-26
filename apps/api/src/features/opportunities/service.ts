import {
  type CreateOpportunityInput,
  type ExpectedAttachment,
  ExpectedAttachmentSchema,
  isEntityClosed,
  isEntityDraft,
  type OpportunitiesListDto,
  type OpportunityDto,
  type OpportunitySummaryDto,
  type PaginationQuery,
  type UpdateOpportunityInput,
} from '@ga-app/shared';
import {
  assertPublicAttachments,
  buildAttachments,
  toAttachmentDto,
} from '../../core/attachments.js';
import { iso, toDate } from '../../core/dates.js';
import { ensureUserStubs, toUserSummary } from '../../core/db/users.js';
import { conflict, forbidden, notFound } from '../../core/errors.js';
import { sanitizeRichText } from '../../core/html.js';
import { paginationMeta } from '../../core/pagination.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import { assertOpensBeforeClosing, planOpening } from '../../core/planned-opening.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import type { OpportunitiesRepository, OpportunityRow } from './repository.js';

export type Actor = Pick<CurrentUser, 'id' | 'isBanned' | 'permissions'>;

/** May duplicate and delete opportunities, and manage all of them, whoever opened them. */
function canAdminister(actor: Actor): boolean {
  return actor.permissions.has('opportunities.manage');
}

export function canManage(opportunity: OpportunityRow, actor: Actor): boolean {
  return canAdminister(actor) || (!actor.isBanned && opportunity.managers.length > 0);
}

export function parseExpectedAttachments(opportunity: OpportunityRow): ExpectedAttachment[] {
  const parsed = ExpectedAttachmentSchema.array().safeParse(opportunity.expectedAttachments);
  return (parsed.data ?? []).sort((a, b) => a.sortOrder - b.sortOrder);
}

function toSummaryDto(row: OpportunityRow, actor: Actor, now: Date): OpportunitySummaryDto {
  const isManager = canManage(row, actor);
  return {
    id: row.id,
    name: row.name,
    publishedSince: iso(row.publishedSince),
    willOpenAt: row.willOpenAt && row.willOpenAt > now ? iso(row.willOpenAt) : null,
    willCloseAt: iso(row.willCloseAt),
    closedAt: iso(row.closedAt),
    archivedAt: iso(row.archivedAt),
    yearOfCreation: row.yearOfCreation,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
    isDraft: isEntityDraft(row, now),
    isClosed: isEntityClosed(row, now),
    canManage: isManager,
    myApplicationStatus: row.applications[0]?.status ?? null,
    ...(isManager ? { numOfApplications: row._count.applications } : {}),
  };
}

export class OpportunitiesService {
  constructor(
    private readonly repo: OpportunitiesRepository,
    private readonly deps: AppDeps,
  ) {}

  // --- Reading ---------------------------------------------------------------------------------

  async list(
    actor: Actor,
    filter: { search?: string; archivedFromYear?: number },
    page: PaginationQuery,
  ): Promise<OpportunitiesListDto> {
    const visible: Prisma.OpportunityWhereInput = canAdminister(actor)
      ? {}
      : actor.isBanned
        ? { publishedSince: { lte: new Date() } }
        : {
            OR: [
              { publishedSince: { lte: new Date() } },
              { managers: { some: { userId: actor.id } } },
            ],
          };
    const search = filter.search?.trim();
    const [{ rows, total }, archivedYears] = await Promise.all([
      this.repo.list(
        {
          ...visible,
          ...(filter.archivedFromYear
            ? { archivedAt: { not: null }, yearOfCreation: filter.archivedFromYear }
            : { archivedAt: null }),
          ...(search ? { id: { in: await this.repo.searchIds(search) } } : {}),
        },
        page,
        actor.id,
      ),
      this.repo.archivedYears(visible),
    ]);
    const now = new Date();
    return {
      opportunities: rows.map((row) => toSummaryDto(row, actor, now)),
      archivedYears,
      ...paginationMeta(page, total),
    };
  }

  /** Loads an opportunity the actor may see; drafts look like they do not exist to others. */
  async requireVisible(id: string, actor: Actor): Promise<OpportunityRow> {
    const opportunity = await this.repo.find(id, actor.id);
    if (!opportunity || (isEntityDraft(opportunity) && !canManage(opportunity, actor))) {
      throw notFound('OPPORTUNITY_NOT_FOUND', 'Opportunity not found');
    }
    return opportunity;
  }

  async get(id: string, actor: Actor): Promise<OpportunityDto> {
    const opportunity = await this.requireVisible(id, actor);
    const details = await this.repo.findDetails(id);
    return {
      ...toSummaryDto(opportunity, actor, new Date()),
      content: opportunity.content,
      contactEmail: opportunity.contactEmail,
      attachments: details.attachments.map(toAttachmentDto),
      expectedAttachments: parseExpectedAttachments(opportunity),
      additionalManagers: canManage(opportunity, actor)
        ? details.managers.map(({ user }) => toUserSummary(user))
        : [],
      canAdminister: canAdminister(actor),
    };
  }

  async view(id: string, user: CurrentUser): Promise<OpportunityDto> {
    const opportunity = await this.get(id, user);
    await this.deps.statistics.recordRead('OPPORTUNITIES', id, user);
    return opportunity;
  }

  // --- Editing ---------------------------------------------------------------------------------

  /** Whoever cannot manage all calls becomes a manager of this one, to see its applications. */
  async create(input: CreateOpportunityInput, actor: Actor): Promise<OpportunityDto> {
    const managerIds = canAdminister(actor)
      ? input.additionalManagersIds
      : [...input.additionalManagersIds, actor.id];
    await assertPublicAttachments(this.deps.prisma, input.attachments);
    await ensureUserStubs(this.deps.prisma, managerIds);
    const plan = planOpening(toDate(input.willOpenAt), null, { opensByHand: false });
    assertOpensBeforeClosing(plan.willOpenAt ?? null, toDate(input.willCloseAt));
    const id = await this.repo.create({
      name: input.name,
      content: sanitizeRichText(input.content),
      contactEmail: input.contactEmail,
      publishedSince: toDate(input.publishedSince),
      ...plan,
      willCloseAt: toDate(input.willCloseAt),
      expectedAttachments: input.expectedAttachments,
      yearOfCreation: new Date().getUTCFullYear(),
      attachments: { create: buildAttachments(input.attachments) },
      managers: { create: connectManagers(managerIds) },
    });
    return this.get(id, actor);
  }

  async update(id: string, input: UpdateOpportunityInput, actor: Actor): Promise<OpportunityDto> {
    const current = await this.get(id, actor);
    const plan = planOpening(
      toDate(input.willOpenAt),
      { willOpenAt: toDate(current.willOpenAt) },
      { opensByHand: false },
    );
    assertOpensBeforeClosing(
      plan.willOpenAt === undefined ? toDate(current.willOpenAt) : plan.willOpenAt,
      toDate(input.willCloseAt === undefined ? current.willCloseAt : input.willCloseAt),
    );
    const { attachments, additionalManagersIds: managers, content, ...fields } = input;
    if (attachments) await assertPublicAttachments(this.deps.prisma, attachments);
    if (managers && !canAdminister(actor)) {
      const existing = new Set(current.additionalManagers.map((manager) => manager.id));
      if (existing.size !== new Set(managers).size || managers.some((m) => !existing.has(m))) {
        throw forbidden('FORBIDDEN', 'Only an opportunities manager can choose the managers');
      }
    }
    if (managers) await ensureUserStubs(this.deps.prisma, managers);

    await this.repo.update(id, {
      ...fields,
      ...(content === undefined ? {} : { content: sanitizeRichText(content) }),
      publishedSince: toDate(input.publishedSince),
      ...plan,
      willCloseAt: toDate(input.willCloseAt),
      ...(attachments
        ? { attachments: { deleteMany: {}, create: buildAttachments(attachments) } }
        : {}),
      ...(managers ? { managers: { deleteMany: {}, create: connectManagers(managers) } } : {}),
    });
    return this.get(id, actor);
  }

  async close(id: string, actor: Actor): Promise<OpportunityDto> {
    const opportunity = await this.requireVisible(id, actor);
    await this.repo.update(id, {
      willOpenAt: null,
      closedAt: opportunity.closedAt ?? new Date(),
    });
    return this.get(id, actor);
  }

  /** A closing time in the past would close it again at once, so opening clears it. */
  async open(id: string, actor: Actor): Promise<OpportunityDto> {
    const { archivedAt, willCloseAt } = await this.requireVisible(id, actor);
    if (archivedAt) {
      throw conflict('OPPORTUNITY_ARCHIVED', 'Unarchive the opportunity before opening it');
    }
    const isPast = willCloseAt !== null && willCloseAt <= new Date();
    await this.repo.update(id, {
      willOpenAt: null,
      closedAt: null,
      ...(isPast ? { willCloseAt: null } : {}),
    });
    return this.get(id, actor);
  }

  async archive(id: string, actor: Actor): Promise<OpportunityDto> {
    const { archivedAt, closedAt } = await this.requireVisible(id, actor);
    const now = new Date();
    await this.repo.update(id, {
      archivedAt: archivedAt ?? now,
      willOpenAt: null,
      closedAt: closedAt ?? now,
    });
    return this.get(id, actor);
  }

  async unarchive(id: string, actor: Actor): Promise<OpportunityDto> {
    await this.requireVisible(id, actor);
    await this.repo.update(id, { archivedAt: null });
    return this.get(id, actor);
  }

  async delete(id: string, actor: Actor): Promise<void> {
    await this.requireVisible(id, actor);
    await this.repo.delete(id);
  }

  /** Copies the call to a new draft, without dates and applications. */
  async duplicate(id: string, actor: Actor): Promise<OpportunityDto> {
    const source = await this.get(id, actor);
    return this.create(
      {
        name: `${source.name} (copy)`.slice(0, 200),
        content: source.content,
        contactEmail: source.contactEmail,
        publishedSince: null,
        willOpenAt: null,
        willCloseAt: null,
        attachments: source.attachments.map(({ mediaFileId, label }) => ({ mediaFileId, label })),
        expectedAttachments: source.expectedAttachments,
        additionalManagersIds: source.additionalManagers.map((manager) => manager.id),
      },
      actor,
    );
  }
}

function connectManagers(ids: readonly string[]) {
  return [...new Set(ids)].map((id) => ({ user: { connect: { id } } }));
}
