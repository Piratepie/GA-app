import type {
  CategoryColor,
  CommunicationDto,
  CommunicationSummaryDto,
  CommunicationsListDto,
  CommunicationsQuery,
  DeadlineDto,
  DeadlinesListDto,
  SaveCommunicationInput,
  SaveDeadlineInput,
  SaveUsefulLinkInput,
  UsefulLinkDto,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { badRequest, notFound } from '../../core/errors.js';
import { sanitizeRichText } from '../../core/html.js';
import { paginationMeta } from '../../core/pagination.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import type { User } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import { NOTIFICATIONS_JOB } from './notifications.js';
import type {
  CommunicationRow,
  DashboardRepository,
  DeadlineRow,
  UsefulLinkRow,
} from './repository.js';

const CLOCK_DIFFERENCE_MS = 60_000;

const imageUrl = (id: string | null) => (id ? `/api/v1/media/images/${id}` : null);

function toCommunicationSummary(row: CommunicationRow): CommunicationSummaryDto {
  const image = imageUrl(row.imageMediaId);
  return {
    id: row.id,
    name: row.name,
    brief: row.brief,
    date: iso(row.date),
    imageMediaId: row.imageMediaId,
    thumbnailUrl: image && `${image}?thumb=true`,
    eventId: row.eventId,
    eventName: row.event?.name ?? null,
    notifyScheduledAt: iso(row.notifyScheduledAt),
    notifiedAt: iso(row.notifiedAt),
    archivedAt: iso(row.archivedAt),
    authorName: row.authorName,
    isPinned: row.isPinned,
    isDraft: row.isDraft,
    isScheduled: !row.isDraft && row.date > new Date(),
  };
}

function toCommunication(row: CommunicationRow): CommunicationDto {
  return {
    ...toCommunicationSummary(row),
    content: row.content,
    imageUrl: imageUrl(row.imageMediaId),
  };
}

function toDeadline(row: DeadlineRow): DeadlineDto {
  return {
    id: row.id,
    name: row.name,
    at: iso(row.at),
    target: row.target ?? '',
    action: row.action ?? '',
    actionColor: row.actionColor as CategoryColor | null,
    eventId: row.eventId,
    eventName: row.event?.name ?? null,
    notifyScheduledAt: iso(row.notifyScheduledAt),
    notifiedAt: iso(row.notifiedAt),
  };
}

function toUsefulLink(row: UsefulLinkRow): UsefulLinkDto {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    eventId: row.eventId,
    eventName: row.event?.name ?? null,
  };
}

export class DashboardService {
  constructor(
    private readonly repo: DashboardRepository,
    private readonly deps: AppDeps,
  ) {}

  async listCommunications(
    user: CurrentUser,
    { page, pageSize, ...filter }: CommunicationsQuery,
  ): Promise<CommunicationsListDto> {
    const publishedAt = user.permissions.has('news.manage') ? undefined : new Date();
    const [{ rows, total }, years] = await Promise.all([
      this.repo.listCommunications({ ...filter, publishedAt }, { page, pageSize }),
      this.repo.communicationYears(publishedAt),
      this.deps.statistics.recordRead('COMMUNICATIONS', null, user),
    ]);
    return {
      communications: rows.map(toCommunicationSummary),
      years,
      ...paginationMeta({ page, pageSize }, total),
    };
  }

  /** To members, a draft or a scheduled article looks like it does not exist. */
  async viewCommunication(id: string, user: CurrentUser): Promise<CommunicationDto> {
    const row = await this.repo.findCommunication(id);
    const isPublished = row && !row.isDraft && row.date <= new Date();
    if (!row || (!isPublished && !user.permissions.has('news.manage')))
      throw notFound('COMMUNICATION_NOT_FOUND', 'Communication not found');
    await this.deps.statistics.recordRead('COMMUNICATIONS', id, user);
    return toCommunication(row);
  }

  async createCommunication(input: SaveCommunicationInput): Promise<CommunicationDto> {
    const row = await this.repo.createCommunication(await this.cleaned(input), new Date());
    await this.planNotification(row.notifyScheduledAt);
    return toCommunication(row);
  }

  async updateCommunication(id: string, input: SaveCommunicationInput): Promise<CommunicationDto> {
    const row = await this.repo.updateCommunication(id, await this.cleaned(input), new Date());
    await this.planNotification(row.notifyScheduledAt);
    return toCommunication(row);
  }

  async archiveCommunication(id: string, archived: boolean): Promise<CommunicationDto> {
    return toCommunication(
      await this.repo.setCommunicationArchived(id, archived ? new Date() : null),
    );
  }

  deleteCommunication(id: string): Promise<void> {
    return this.repo.deleteCommunication(id);
  }

  async listDeadlines(user: User, year?: number): Promise<DeadlinesListDto> {
    const [rows, years] = await Promise.all([
      this.repo.listDeadlines(new Date(), year),
      this.repo.deadlineYears(),
      this.deps.statistics.recordRead('DEADLINES', null, user),
    ]);
    return { deadlines: rows.map(toDeadline), years };
  }

  async createDeadline(input: SaveDeadlineInput): Promise<DeadlineDto> {
    const row = await this.repo.createDeadline(input, new Date());
    await this.planNotification(row.notifyScheduledAt);
    return toDeadline(row);
  }

  async updateDeadline(id: string, input: SaveDeadlineInput): Promise<DeadlineDto> {
    const row = await this.repo.updateDeadline(id, input, new Date());
    await this.planNotification(row.notifyScheduledAt);
    return toDeadline(row);
  }

  deleteDeadline(id: string): Promise<void> {
    return this.repo.deleteDeadline(id);
  }

  async listLinks(user: User): Promise<UsefulLinkDto[]> {
    const [rows] = await Promise.all([
      this.repo.listLinks(),
      this.deps.statistics.recordRead('USEFUL_LINKS', null, user),
    ]);
    return rows.map(toUsefulLink);
  }

  async createLink(input: SaveUsefulLinkInput): Promise<UsefulLinkDto> {
    return toUsefulLink(await this.repo.createLink(input));
  }

  async updateLink(id: string, input: SaveUsefulLinkInput): Promise<UsefulLinkDto> {
    return toUsefulLink(await this.repo.updateLink(id, input));
  }

  deleteLink(id: string): Promise<void> {
    return this.repo.deleteLink(id);
  }

  async swapLinks(id: string, otherId: string): Promise<UsefulLinkDto[]> {
    if (id === otherId) throw badRequest('SAME_LINK', 'A link cannot swap places with itself');
    if (!(await this.repo.swapLinks(id, otherId))) {
      throw notFound('LINK_NOT_FOUND', 'Useful link not found');
    }
    return (await this.repo.listLinks()).map(toUsefulLink);
  }

  private async cleaned(input: SaveCommunicationInput): Promise<SaveCommunicationInput> {
    if (input.imageMediaId && !(await this.repo.isImage(input.imageMediaId))) {
      throw badRequest('INVALID_IMAGE', 'The image does not exist');
    }
    // A clock that runs a little ahead must not turn "publish now" into "publish later"
    const now = Date.now();
    const isNow = Date.parse(input.date) - now < CLOCK_DIFFERENCE_MS;
    return {
      ...input,
      date: isNow ? new Date(Math.min(Date.parse(input.date), now)).toISOString() : input.date,
      content: sanitizeRichText(input.content),
    };
  }

  /** The sweep runs every minute anyway. This makes it run at the chosen moment as well. */
  private async planNotification(at: Date | null): Promise<void> {
    if (!at || at < new Date()) return;
    try {
      await this.deps.jobs.runAt(NOTIFICATIONS_JOB, at);
    } catch (err) {
      this.deps.logger.warn({ err }, 'Could not plan a notification; the next sweep sends it');
    }
  }
}
