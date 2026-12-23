import {
  type ActivityCheckDto,
  type ActivityDetails,
  ActivityDetailsSchema,
  type ActivityEntryDto,
  type ActivityFilter,
  type ActivityListDto,
  type PaginationQuery,
} from '@ga-app/shared';
import type { ActivityLog } from '../../core/activity/index.js';
import { iso } from '../../core/dates.js';
import { fullName } from '../../core/db/users.js';
import { badRequest } from '../../core/errors.js';
import { paginate, paginationMeta } from '../../core/pagination.js';
import { buildXlsx } from '../../core/spreadsheet.js';
import type { ActivityLogEntry } from '../../generated/prisma/client.js';
import type { ActivityRepository } from './repository.js';

/** Excel becomes slow above this, and the file has to fit in memory. */
const MAX_EXPORT_ROWS = 50_000;
const MAX_CELL_LENGTH = 32_000;

function parseDetails(json: string | null): ActivityDetails | null {
  return json === null ? null : ActivityDetailsSchema.parse(JSON.parse(json));
}

export class ActivityService {
  constructor(
    private readonly repo: ActivityRepository,
    private readonly log: ActivityLog,
  ) {}

  async list({
    page,
    pageSize,
    ...filter
  }: ActivityFilter & PaginationQuery): Promise<ActivityListDto> {
    const where = await this.repo.where(filter);
    const { rows, total } = await this.repo.list(where, paginate({ page, pageSize }));
    return { entries: await this.toDtos(rows), meta: paginationMeta({ page, pageSize }, total) };
  }

  async check(fingerprint?: string): Promise<ActivityCheckDto> {
    const [result, match] = await Promise.all([
      this.log.check(),
      fingerprint ? this.repo.findByHash(fingerprint) : null,
    ]);
    return { ...result, match: match && { seq: match.seq, at: iso(match.at) } };
  }

  async export(filter: ActivityFilter): Promise<Buffer> {
    const where = await this.repo.where(filter);
    const { rows, total } = await this.repo.list(where, { take: MAX_EXPORT_ROWS });
    if (total > rows.length) {
      throw badRequest('TOO_MANY_ENTRIES', 'Choose a shorter period to export');
    }
    const entries = await this.toDtos(rows);
    return buildXlsx([
      {
        name: 'Activity log',
        header: [
          'Number',
          'Time (UTC)',
          'Action',
          'By',
          'Username',
          'As',
          'What',
          'About',
          'Changes',
          'Fingerprint',
        ],
        rows: entries.map((entry, index) => [
          entry.seq,
          new Date(entry.at),
          entry.action,
          entry.actor?.name ?? '',
          entry.actor?.id ?? '',
          entry.actorKind,
          entry.details?.label ?? '',
          entry.details?.people.map((person) => person.id).join(', ') ?? '(removed)',
          (entry.details?.changes ? JSON.stringify(entry.details.changes) : '').slice(
            0,
            MAX_CELL_LENGTH,
          ),
          rows[index]?.hash ?? '',
        ]),
      },
    ]);
  }

  /** Names are looked up now, so that somebody who changes their name is still recognised. */
  private async toDtos(rows: readonly ActivityLogEntry[]): Promise<ActivityEntryDto[]> {
    const parsed = rows.map((row) => ({ row, details: parseDetails(row.details) }));
    const ids = new Set(
      parsed.flatMap(({ row, details }) => [
        ...(row.actorId ? [row.actorId] : []),
        ...(details?.people ?? []),
      ]),
    );
    const users = await this.repo.namesOf([...ids]);
    const names = new Map(users.map((user) => [user.id, fullName(user)]));
    const toPerson = (id: string) => ({ id, name: names.get(id) || id });
    return parsed.map(({ row, details }) => ({
      seq: row.seq,
      at: iso(row.at),
      action: row.action,
      actorKind: row.actorKind,
      actor: row.actorId ? toPerson(row.actorId) : null,
      details: details && { ...details, people: (details.people ?? []).map(toPerson) },
    }));
  }
}
