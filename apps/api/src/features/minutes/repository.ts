import { USER_SUMMARY_SELECT } from '../../core/db/users.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';

const PROPOSAL_SELECT = {
  id: true,
  number: true,
  title: true,
  proposerName: true,
  status: true,
  outcome: true,
  votingSessionId: true,
  parent: { select: { number: true } },
} satisfies Prisma.ProposalSelect;

/** Only what was public: a proposal that was withdrawn later is still part of the record. */
const WAS_PUBLISHED = { publishedAt: { not: null } } satisfies Prisma.ProposalWhereInput;

const EVENT_INCLUDE = {
  agendaItems: {
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    include: {
      topic: {
        select: {
          id: true,
          name: true,
          publishedSince: true,
          posts: {
            // Only what the room dealt with, and a question that was asked twice only once.
            where: {
              kind: 'QUESTION',
              sameAsId: null,
              OR: [{ completedAt: { not: null } }, { discussedAt: { not: null } }],
            },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: {
              summary: true,
              text: true,
              isAnonymous: true,
              isProcedural: true,
              author: { select: USER_SUMMARY_SELECT },
            },
          },
        },
      },
    },
  },
  proposals: {
    where: WAS_PUBLISHED,
    orderBy: [{ number: 'asc' }, { id: 'asc' }],
    select: {
      ...PROPOSAL_SELECT,
      parentId: true,
      amendments: {
        where: WAS_PUBLISHED,
        orderBy: [{ number: 'asc' }, { id: 'asc' }],
        select: PROPOSAL_SELECT,
      },
    },
  },
} satisfies Prisma.GaEventInclude;

export type MinutesEvent = Prisma.GaEventGetPayload<{ include: typeof EVENT_INCLUDE }>;

export class MinutesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findEvent(id: string): Promise<MinutesEvent | null> {
    return this.prisma.gaEvent.findUnique({ where: { id }, include: EVENT_INCLUDE });
  }

  getConfiguration() {
    return this.prisma.appConfiguration.findUniqueOrThrow({
      where: { id: 1 },
      select: { timezone: true, gaRules: true, votingEntityLabel: true, usersOriginDisplay: true },
    });
  }
}
