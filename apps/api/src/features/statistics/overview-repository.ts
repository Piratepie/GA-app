import type { StatisticEntityType } from '@ga-app/shared';
import { FORMER_MEMBER_ID } from '../../core/db/users.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';

export interface ReadsFilter {
  entityType?: StatisticEntityType | undefined;
  /** First and last hour, as `2026-12-31T23`. */
  firstHour: string;
  lastHour: string;
}

export interface Period {
  since: Date;
  to: Date;
}

const matches = ({ entityType, firstHour, lastHour }: ReadsFilter) => Prisma.sql`
  hour_bucket BETWEEN ${firstHour} AND ${lastHour}
  ${entityType ? Prisma.sql`AND entity_type = ${entityType}::statistic_entity_type` : Prisma.empty}`;

/** Everybody who signed in at least once. Others are names that somebody typed in a list. */
const MEMBERS = { id: { not: FORMER_MEMBER_ID }, lastLoginAt: { not: null } };

export class OverviewRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async people(filter: ReadsFilter): Promise<{ people: number; returning: number }> {
    const [row] = await this.prisma.$queryRaw<Array<{ people: number; returning: number }>>`
      SELECT count(*)::int AS people, count(*) FILTER (WHERE days > 1)::int AS returning
      FROM (
        SELECT count(DISTINCT left(hour_bucket, 10)) AS days
        FROM statistic_entries WHERE ${matches(filter)} GROUP BY user_hash
      ) AS visitors`;
    return row ?? { people: 0, returning: 0 };
  }

  /** `intervalLength` is the length of the part of an hour that names its interval. */
  timeline(filter: ReadsFilter, intervalLength: number) {
    return this.prisma.$queryRaw<Array<{ interval: string; people: number }>>`
      SELECT interval, count(DISTINCT user_hash)::int AS people
      FROM (
        SELECT left(hour_bucket, ${intervalLength}::int) AS interval, user_hash
        FROM statistic_entries WHERE ${matches(filter)}
      ) AS reads
      GROUP BY interval`;
  }

  peoplePerCountry(filter: ReadsFilter) {
    return this.prisma.$queryRaw<Array<{ name: string; people: number }>>`
      SELECT country AS name, count(DISTINCT user_hash)::int AS people
      FROM statistic_entries WHERE ${matches(filter)} GROUP BY country`;
  }

  peoplePerSection(filter: ReadsFilter) {
    return this.prisma.$queryRaw<Array<{ country: string; name: string; people: number }>>`
      SELECT country, section AS name, count(DISTINCT user_hash)::int AS people
      FROM statistic_entries WHERE ${matches(filter)} GROUP BY country, section`;
  }

  peoplePerType(filter: ReadsFilter) {
    return this.prisma.$queryRaw<Array<{ entityType: StatisticEntityType; people: number }>>`
      SELECT entity_type AS "entityType", count(DISTINCT user_hash)::int AS people
      FROM statistic_entries WHERE ${matches(filter)}
      GROUP BY entity_type ORDER BY people DESC, entity_type`;
  }

  /** Only what everybody can open now, so no draft or deleted item gives away its name. */
  mostRead(filter: ReadsFilter, now: Date, limit: number) {
    return this.prisma.$queryRaw<
      Array<{ entityType: StatisticEntityType; entityId: string; name: string; people: number }>
    >`
      SELECT items.entity_type AS "entityType", items.id AS "entityId", items.name,
             count(DISTINCT user_hash)::int AS people
      FROM statistic_entries
      JOIN (
        SELECT 'TOPICS'::statistic_entity_type AS entity_type, id, name FROM topics
          WHERE published_since <= ${now}
        UNION ALL
        SELECT 'OPPORTUNITIES', id, name FROM opportunities WHERE published_since <= ${now}
        UNION ALL
        SELECT 'COMMUNICATIONS', id, name FROM communications
          WHERE archived_at IS NULL AND NOT is_draft AND date <= ${now}
        UNION ALL
        SELECT 'PROPOSALS', id, title FROM proposals WHERE status = 'PUBLISHED'
      ) AS items
        ON items.entity_type = statistic_entries.entity_type
        AND items.id = statistic_entries.entity_id
      WHERE hour_bucket BETWEEN ${filter.firstHour} AND ${filter.lastHour}
      ${
        filter.entityType
          ? Prisma.sql`AND items.entity_type = ${filter.entityType}::statistic_entity_type`
          : Prisma.empty
      }
      GROUP BY items.entity_type, items.id, items.name
      ORDER BY people DESC, items.name
      LIMIT ${limit}`;
  }

  async accountsPerSection() {
    const rows = await this.prisma.user.groupBy({
      by: ['country', 'section'],
      where: MEMBERS,
      _count: { _all: true },
    });
    return rows.map(({ country, section, _count }) => ({
      country,
      name: section,
      accounts: _count._all,
    }));
  }

  newAccounts({ since, to }: Period): Promise<number> {
    return this.prisma.user.count({ where: { ...MEMBERS, createdAt: { gte: since, lte: to } } });
  }

  /** Counts only. Who did it, or from which country, could give away an anonymous message. */
  async activity({ since, to }: Period) {
    const during = { gte: since, lte: to };
    const created = { where: { createdAt: during } };
    const [
      questions,
      answers,
      liveMessages,
      questionUpvotes,
      messageUpvotes,
      applications,
      proposals,
      floorRequests,
    ] = await Promise.all([
      this.prisma.question.count(created),
      this.prisma.answer.count(created),
      this.prisma.liveMessage.count(created),
      this.prisma.questionUpvote.count(created),
      this.prisma.liveMessageUpvote.count(created),
      this.prisma.application.count(created),
      this.prisma.proposal.count({ where: { submittedAt: during } }),
      this.prisma.speakerRequest.count({ where: { requestedAt: during } }),
    ]);
    return {
      questions,
      answers,
      liveMessages,
      upvotes: questionUpvotes + messageUpvotes,
      applications,
      proposals,
      floorRequests,
    };
  }

  /** Seats that voted, never what they chose, and only once nobody can vote any more. */
  turnout({ since, to }: Period, now: Date) {
    return this.prisma.$queryRaw<Array<{ id: string; name: string; seats: number; voted: number }>>`
      SELECT sessions.id, sessions.name, count(tickets.id)::int AS seats,
             count(tickets.voted_at)::int AS voted
      FROM voting_sessions AS sessions
      JOIN voting_tickets AS tickets ON tickets.session_id = sessions.id
      WHERE sessions.type IN ('FORM_SECRET', 'FORM_PUBLIC')
        AND sessions.archived_at IS NULL
        AND sessions.ends_at BETWEEN ${since} AND ${to} AND sessions.ends_at <= ${now}
      GROUP BY sessions.id
      ORDER BY sessions.ends_at DESC, sessions.name`;
  }
}
