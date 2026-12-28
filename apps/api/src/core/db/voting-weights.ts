import {
  type Fraction,
  FractionSchema,
  type VotingWeightRow,
  VotingWeightRowSchema,
} from '@ga-app/shared';
import type { Prisma } from '../../generated/prisma/client.js';

/** The published weights of an assembly, or null when they are not published yet. */
export async function findPublishedWeights(
  db: Pick<Prisma.TransactionClient, 'publishedVotingWeights'>,
  eventId: string,
): Promise<{
  referenceDate: Date;
  publishedAt: Date;
  equalShare: Fraction;
  rows: VotingWeightRow[];
} | null> {
  const row = await db.publishedVotingWeights.findUnique({ where: { eventId } });
  return (
    row && {
      ...row,
      equalShare: FractionSchema.parse(row.equalShare),
      rows: VotingWeightRowSchema.array().parse(row.rows),
    }
  );
}
