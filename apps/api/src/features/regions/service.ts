import type { RegionDto, SaveRegionInput } from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { isErrorCode } from '../../core/db/error-codes.js';
import { fullName } from '../../core/db/users.js';
import { conflict, notFound } from '../../core/errors.js';
import type { RegionRow, RegionsRepository } from './repository.js';

const toDto = (row: RegionRow): RegionDto => ({
  id: row.id,
  name: row.name,
  organisationCodes: row.organisations.map(({ code }) => code),
  coordinators: row.coordinators.map(({ user }) => ({
    id: user.id,
    name: fullName(user) || user.id,
  })),
  updatedAt: iso(row.updatedAt),
});

export class RegionsService {
  constructor(private readonly repo: RegionsRepository) {}

  async list(): Promise<RegionDto[]> {
    return (await this.repo.list()).map(toDto);
  }

  async save(id: string | null, input: SaveRegionInput): Promise<RegionDto> {
    if (id && !(await this.repo.exists(id))) throw regionNotFound();
    if (id && !input.updatedAt) throw regionChanged();
    try {
      const row = await this.repo.save(id, input);
      if (!row) throw regionChanged();
      return toDto(row);
    } catch (err) {
      if (isErrorCode(err, 'P2002')) {
        throw conflict('REGION_NAME_TAKEN', 'There is already a region with this name');
      }
      throw err;
    }
  }

  async delete(id: string): Promise<void> {
    if (!(await this.repo.delete(id))) throw regionNotFound();
  }
}

const regionChanged = () =>
  conflict('REGION_CHANGED', 'Somebody else changed the region in the meantime');
const regionNotFound = () => notFound('REGION_NOT_FOUND', 'Region not found');
