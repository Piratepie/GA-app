import type { AgendaDto, PublishAgendaInput } from '@ga-app/shared';
import { conflict } from '../../core/errors.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import type { Agenda } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import type { AgendaRepository, Tx } from './repository.js';

const NOTIFICATION_EVENTS = { PROVISIONAL: 'agenda.provisional', FINAL: 'agenda.final' } as const;

/** Changes the agenda while nobody else does, and tells every open screen. */
export type ChangeAgenda = (
  eventId: string,
  actor: CurrentUser,
  fn: (tx: Tx, agenda: Agenda) => Promise<unknown>,
) => Promise<AgendaDto>;

/** Sends out the provisional and the final agenda (Statutes 37.5), and keeps a copy of each. */
export class AgendaPublications {
  constructor(
    private readonly repo: AgendaRepository,
    private readonly deps: Pick<AppDeps, 'notifier'>,
    private readonly change: ChangeAgenda,
  ) {}

  async publish(
    eventId: string,
    { stage, notify }: PublishAgendaInput,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    const agenda = await this.change(eventId, actor, async (tx) => {
      const last = await this.repo.findLastPublication(eventId, tx);
      if (stage === 'PROVISIONAL' && last?.stage === 'FINAL') {
        throw conflict('FINAL_AGENDA_PUBLISHED', 'The final agenda has already been published');
      }
      const items = await this.repo.listPublishedItems(eventId, tx);
      if (items.length === 0) {
        throw conflict('AGENDA_EMPTY', 'Add an item before you publish the agenda');
      }
      await this.repo.addPublication(tx, eventId, stage, items);
      await this.repo.updateAgenda(tx, eventId, { isPublished: true });
    });
    if (!notify) return agenda;
    await this.deps.notifier.notify(
      {
        event: NOTIFICATION_EVENTS[stage],
        target: { type: 'agenda', id: eventId },
        title: agenda.event?.name ?? '',
        path: `/agenda?event=${eventId}`,
        actorId: actor.id,
      },
      await this.repo.listMemberIds(),
    );
    return agenda;
  }
}
