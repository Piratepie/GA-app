import type { CreateGaEventInput, GaEventDto, UpdateGaEventInput } from '@ga-app/shared';
import { isoDay, toDate } from '../../core/dates.js';
import { conflict, notFound } from '../../core/errors.js';
import type { GaEvent } from '../../generated/prisma/client.js';
import type { EventsRepository } from './repository.js';

function toGaEventDto(ev: GaEvent): GaEventDto {
  return {
    id: ev.id,
    name: ev.name,
    startsOn: isoDay(ev.startsOn),
    archivedAt: ev.archivedAt ? ev.archivedAt.toISOString() : null,
    createdAt: ev.createdAt.toISOString(),
    updatedAt: ev.updatedAt.toISOString(),
  };
}

const toEventData = (input: UpdateGaEventInput) => ({
  name: input.name.trim(),
  startsOn: toDate(input.startsOn),
});

export class EventsService {
  constructor(private readonly repo: EventsRepository) {}

  async list(includeArchived: boolean): Promise<GaEventDto[]> {
    const rows = await this.repo.list(includeArchived);
    return rows.map(toGaEventDto);
  }

  async getById(id: string): Promise<GaEventDto> {
    const ev = await this.repo.findById(id);
    if (!ev) {
      throw notFound('EVENT_NOT_FOUND', 'Event not found');
    }
    return toGaEventDto(ev);
  }

  async create(input: CreateGaEventInput): Promise<GaEventDto> {
    const created = await this.repo.create(toEventData(input));
    return toGaEventDto(created);
  }

  async update(id: string, input: UpdateGaEventInput): Promise<GaEventDto> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      throw notFound('EVENT_NOT_FOUND', 'Event not found');
    }
    const updated = await this.repo.update(id, toEventData(input));
    return toGaEventDto(updated);
  }

  async archive(id: string): Promise<GaEventDto> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      throw notFound('EVENT_NOT_FOUND', 'Event not found');
    }
    const updated = await this.repo.setArchivedAt(id, existing.archivedAt ?? new Date());
    return toGaEventDto(updated);
  }

  async unarchive(id: string): Promise<GaEventDto> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      throw notFound('EVENT_NOT_FOUND', 'Event not found');
    }
    const updated = await this.repo.setArchivedAt(id, null);
    return toGaEventDto(updated);
  }

  async delete(id: string): Promise<void> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      throw notFound('EVENT_NOT_FOUND', 'Event not found');
    }
    const refs = await this.repo.countReferences(id);
    if (refs.topics > 0 || refs.votingSessions > 0 || refs.agendaItems > 0 || refs.proposals > 0) {
      throw conflict(
        'EVENT_IN_USE',
        'Cannot delete event because it is referenced by existing topics, voting sessions, proposals or an agenda. Archive it instead.',
      );
    }
    await this.repo.delete(id);
  }
}
