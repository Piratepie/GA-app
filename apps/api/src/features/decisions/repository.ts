import type { RegisterVoteInput } from '@ga-app/shared';
import { type PastDecision, Prisma, type PrismaClient } from '../../generated/prisma/client.js';

const PROPOSAL_SELECT = {
  id: true,
  number: true,
  title: true,
  kind: true,
  outcome: true,
  parentId: true,
  currentText: true,
  proposedText: true,
  votingSessionId: true,
  parent: { select: { number: true } },
  event: { select: { name: true, startsOn: true } },
} satisfies Prisma.ProposalSelect;

export type ProposalRow = Prisma.ProposalGetPayload<{ select: typeof PROPOSAL_SELECT }>;
export type PastDecisionData = Omit<PastDecision, 'id' | 'createdAt' | 'updatedAt'>;

export class DecisionsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getTimezone(): Promise<string> {
    const config = await this.prisma.appConfiguration.findUnique({
      where: { id: 1 },
      select: { timezone: true },
    });
    return config?.timezone ?? 'Europe/Brussels';
  }

  listPublishedProposals(): Promise<ProposalRow[]> {
    return this.prisma.proposal.findMany({
      where: { status: 'PUBLISHED' },
      select: PROPOSAL_SELECT,
      orderBy: [{ number: 'asc' }, { id: 'asc' }],
    });
  }

  listPast(): Promise<PastDecision[]> {
    return this.prisma.pastDecision.findMany({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
  }

  /** Null when the register has this decision already. */
  async create(data: PastDecisionData): Promise<string | null> {
    return unlessDuplicate(async () => (await this.prisma.pastDecision.create({ data })).id);
  }

  /** Returns how many were new. */
  async createMany(data: PastDecisionData[]): Promise<number> {
    return (await this.prisma.pastDecision.createMany({ data, skipDuplicates: true })).count;
  }

  async update(id: string, data: PastDecisionData): Promise<string | null> {
    return unlessDuplicate(
      async () => (await this.prisma.pastDecision.update({ where: { id }, data })).id,
    );
  }

  async delete(id: string): Promise<void> {
    await this.prisma.pastDecision.deleteMany({ where: { id } });
  }

  async updateBallot(id: string, { kind, isIncluded }: RegisterVoteInput): Promise<void> {
    await this.prisma.votingBallot.update({
      where: { id },
      data: { decisionKind: kind, inRegister: isIncluded },
    });
  }
}

async function unlessDuplicate<T>(save: () => Promise<T>): Promise<T | null> {
  try {
    return await save();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
      return null;
    throw error;
  }
}
