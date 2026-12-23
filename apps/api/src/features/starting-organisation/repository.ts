import type { PickedOrganisation } from '@ga-app/shared';
import type { GaEvent, Prisma, PrismaClient } from '../../generated/prisma/client.js';

type Tx = Prisma.TransactionClient;

const PICK_INCLUDE = {
  pickedBy: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.StartingOrganisationPickInclude;
export type PickRow = Prisma.StartingOrganisationPickGetPayload<{ include: typeof PICK_INCLUDE }>;

export class StartingOrganisationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** One pick at a time for an event. */
  withLockedEvent<T>(eventId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ga_events WHERE id = ${eventId} FOR UPDATE`;
      return work(tx);
    });
  }

  findEvent(id: string, db: Tx = this.prisma): Promise<GaEvent | null> {
    return db.gaEvent.findUnique({ where: { id } });
  }

  /** The newest first. */
  listPicks(eventId: string, db: Tx = this.prisma): Promise<PickRow[]> {
    return db.startingOrganisationPick.findMany({
      where: { eventId },
      include: PICK_INCLUDE,
      orderBy: { pickedAt: 'desc' },
    });
  }

  async listVotingOrganisations(db: Tx = this.prisma): Promise<PickedOrganisation[]> {
    const rows = await db.nationalOrganisation.findMany({
      where: { hasVotingRight: true },
      select: { code: true, name: true },
    });
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  }

  addPick(tx: Tx, data: Prisma.StartingOrganisationPickUncheckedCreateInput): Promise<unknown> {
    return tx.startingOrganisationPick.create({ data });
  }
}
