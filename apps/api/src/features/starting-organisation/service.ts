import { randomInt } from 'node:crypto';
import {
  PickedOrganisationListSchema,
  type PickStartingOrganisation,
  type StartingOrganisationDto,
  type StartingOrganisationPickDto,
} from '@ga-app/shared';
import { fullName } from '../../core/db/users.js';
import { conflict, notFound } from '../../core/errors.js';
import type { CurrentUser } from '../../core/permissions/effective.js';
import { type RealtimeHub, realtimeChannels } from '../../core/realtime/hub.js';
import { PICK_PERMISSIONS } from './permissions.js';
import type { PickRow, StartingOrganisationRepository } from './repository.js';

function toDto({ pickedBy, ...pick }: PickRow): StartingOrganisationPickDto {
  return {
    id: pick.id,
    code: pick.code,
    name: pick.name,
    organisations: PickedOrganisationListSchema.parse(pick.organisations),
    reason: pick.reason,
    pickedAt: pick.pickedAt.toISOString(),
    pickedBy: pickedBy && (fullName(pickedBy) || pickedBy.id),
  };
}

export class StartingOrganisationService {
  constructor(
    private readonly repo: StartingOrganisationRepository,
    private readonly realtime: RealtimeHub,
  ) {}

  async get(eventId: string, user: CurrentUser): Promise<StartingOrganisationDto> {
    const [event, picks, organisations] = await Promise.all([
      this.repo.findEvent(eventId),
      this.repo.listPicks(eventId),
      this.repo.listVotingOrganisations(),
    ]);
    if (!event) throw eventNotFound();
    return {
      event: { id: event.id, name: event.name },
      canPick:
        !event.archivedAt &&
        PICK_PERMISSIONS.some((permission) => user.permissions.has(permission)),
      organisations,
      picks: picks.map(toDto),
    };
  }

  /** The server picks, with the random numbers it also uses for secrets. The wheel only shows it. */
  async pick(
    eventId: string,
    input: PickStartingOrganisation,
    user: CurrentUser,
  ): Promise<StartingOrganisationDto> {
    await this.repo.withLockedEvent(eventId, async (tx) => {
      const event = await this.repo.findEvent(eventId, tx);
      if (!event) throw eventNotFound();
      if (event.archivedAt) throw conflict('EVENT_ARCHIVED', 'This event is archived');
      const [current] = await this.repo.listPicks(eventId, tx);
      if ((current?.id ?? null) !== input.replacesPickId) {
        throw conflict('ALREADY_PICKED', 'Somebody else picked a starting country just now');
      }
      const organisations = await this.repo.listVotingOrganisations(tx);
      const picked = organisations[randomInt(Math.max(organisations.length, 1))];
      if (!picked) {
        throw conflict('NO_ORGANISATIONS', 'No National Organisation has the right to vote');
      }
      await this.repo.addPick(tx, {
        ...picked,
        eventId,
        organisations,
        reason: current ? input.reason : null,
        pickedByUserId: user.id,
      });
    });
    this.realtime.publish(
      realtimeChannels.startingOrganisation(eventId),
      'startingOrganisation.picked',
      {},
    );
    return this.get(eventId, user);
  }
}

function eventNotFound() {
  return notFound('EVENT_NOT_FOUND', 'Event not found');
}
