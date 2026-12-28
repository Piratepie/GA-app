import {
  MAX_NATIONAL_ORGANISATIONS,
  type NationalOrganisationDto,
  type SaveNationalOrganisationInput,
  type UpdateOrganisationValuesInput,
} from '@ga-app/shared';
import { isErrorCode } from '../../core/db/error-codes.js';
import { badRequest, conflict, notFound } from '../../core/errors.js';
import type { NationalOrganisation } from '../../generated/prisma/client.js';
import type { NationalOrganisationsRepository, Tx } from './repository.js';

function toDto(row: NationalOrganisation): NationalOrganisationDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    sectionCount: row.sectionCount,
    hasVotingRight: row.hasVotingRight,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class NationalOrganisationsService {
  constructor(private readonly repo: NationalOrganisationsRepository) {}

  async list(): Promise<NationalOrganisationDto[]> {
    return (await this.repo.list()).map(toDto);
  }

  async create(input: SaveNationalOrganisationInput): Promise<NationalOrganisationDto> {
    return toDto(
      await this.change(async (tx) => {
        const created = await this.repo.create(input, tx);
        await this.assertNotTooMany(tx);
        return created;
      }),
    );
  }

  async update(id: string, input: SaveNationalOrganisationInput): Promise<NationalOrganisationDto> {
    return toDto(
      await this.change(async (tx) => {
        await this.repo.keepInRegion(id, input.code, tx);
        return this.repo.update({ id }, input, tx);
      }),
    );
  }

  async updateValues(input: UpdateOrganisationValuesInput): Promise<NationalOrganisationDto[]> {
    await this.change((tx) => this.repo.updateValues(input, tx));
    return this.list();
  }

  /** Adds what is new and changes what has the same code. Others in the list stay as they are. */
  async import(rows: readonly SaveNationalOrganisationInput[]): Promise<NationalOrganisationDto[]> {
    await this.change(async (tx) => {
      const existing = new Set((await this.repo.list(tx)).map(({ code }) => code));
      for (const row of rows) {
        if (existing.has(row.code)) await this.repo.update({ code: row.code }, row, tx);
        else await this.repo.create(row, tx);
      }
      await this.assertNotTooMany(tx);
    });
    return this.list();
  }

  async delete(id: string): Promise<void> {
    try {
      if (!(await this.repo.delete(id))) throw organisationNotFound();
    } catch (err) {
      if (isErrorCode(err, 'P2003')) {
        throw conflict('ORGANISATION_IN_USE', 'It registered delegates or holds a proxy');
      }
      throw err;
    }
  }

  private async assertNotTooMany(tx: Tx): Promise<void> {
    if ((await this.repo.list(tx)).length > MAX_NATIONAL_ORGANISATIONS) {
      throw badRequest(
        'TOO_MANY_ORGANISATIONS',
        `The list can have at most ${MAX_NATIONAL_ORGANISATIONS} National Organisations`,
      );
    }
  }

  private async change<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await this.repo.change(work);
    } catch (err) {
      if (isErrorCode(err, 'P2002')) {
        throw conflict(
          'ORGANISATION_EXISTS',
          'There is already a National Organisation with this code or name',
        );
      }
      if (isErrorCode(err, 'P2025')) throw organisationNotFound();
      throw err;
    }
  }
}

function organisationNotFound() {
  return notFound('ORGANISATION_NOT_FOUND', 'National Organisation not found');
}
