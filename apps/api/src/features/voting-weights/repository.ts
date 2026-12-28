import type { Fraction, VotingWeightRow, WeightInput } from '@ga-app/shared';
import { findPublishedWeights } from '../../core/db/voting-weights.js';
import type { GaEvent, PrismaClient } from '../../generated/prisma/client.js';

export class VotingWeightsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findEvent(id: string): Promise<GaEvent | null> {
    return this.prisma.gaEvent.findUnique({ where: { id } });
  }

  findPublished(eventId: string) {
    return findPublishedWeights(this.prisma, eventId);
  }

  async listOrganisations(): Promise<WeightInput[]> {
    const rows = await this.prisma.nationalOrganisation.findMany({
      select: { code: true, name: true, sectionCount: true, hasVotingRight: true },
    });
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  }

  async publish(
    eventId: string,
    data: {
      referenceDate: Date;
      equalShare: Fraction;
      rows: VotingWeightRow[];
      publishedById: string;
    },
  ): Promise<void> {
    const values = { ...data, publishedAt: new Date() };
    await this.prisma.publishedVotingWeights.upsert({
      where: { eventId },
      create: { eventId, ...values },
      update: values,
    });
  }

  async withdraw(eventId: string): Promise<boolean> {
    return (await this.prisma.publishedVotingWeights.deleteMany({ where: { eventId } })).count > 0;
  }

  getSettings() {
    return this.prisma.appConfiguration.findUnique({
      where: { id: 1 },
      select: { gaRules: true, timezone: true },
    });
  }
}
