import type { SaveNationalOrganisationInput, UpdateOrganisationValuesInput } from '@ga-app/shared';
import {
  type NationalOrganisation,
  Prisma,
  type PrismaClient,
} from '../../generated/prisma/client.js';

export type Tx = Prisma.TransactionClient;

export class NationalOrganisationsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** One change of the list at a time, so that the maximum and an import are exact. */
  async change<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`LOCK TABLE national_organisations IN SHARE ROW EXCLUSIVE MODE`;
      return work(tx);
    });
  }

  async list(db: Tx = this.prisma): Promise<NationalOrganisation[]> {
    const rows = await db.nationalOrganisation.findMany();
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  }

  create(input: SaveNationalOrganisationInput, tx: Tx): Promise<NationalOrganisation> {
    return tx.nationalOrganisation.create({ data: input });
  }

  update(
    where: { id: string } | { code: string },
    input: Partial<SaveNationalOrganisationInput>,
    tx: Tx,
  ): Promise<NationalOrganisation> {
    return tx.nationalOrganisation.update({ where, data: input });
  }

  async updateValues(input: UpdateOrganisationValuesInput, tx: Tx): Promise<void> {
    for (const { id, sectionCount, hasVotingRight } of input.organisations) {
      await this.update({ id }, { sectionCount, hasVotingRight }, tx);
    }
  }

  async delete(id: string): Promise<boolean> {
    return (await this.prisma.nationalOrganisation.deleteMany({ where: { id } })).count > 0;
  }
}

export function isErrorCode(err: unknown, code: 'P2002' | 'P2003' | 'P2025'): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
}
