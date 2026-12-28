import {
  type AgendaDto,
  type AgendaStage,
  dayIn,
  daysBefore,
  type GaRules,
  type NextPublicationDto,
  type PublishAgendaInput,
  parseGaRules,
} from '@ga-app/shared';
import { isoDay } from '../../core/dates.js';
import { conflict } from '../../core/errors.js';
import { isModuleEnabled } from '../../core/modules/registry.js';
import { type CurrentUser, findPeopleWith } from '../../core/permissions/index.js';
import type { Agenda, GaEvent } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import type { ChangeAgenda } from './motions.js';
import type { AgendaRepository, Tx } from './repository.js';

/** From this many days before a deadline, the agenda warns about it. */
const NEAR_DAYS = 7;
/** On these days before a deadline, the team also gets a notification. */
const REMINDER_DAYS = [NEAR_DAYS, 1];

const NOTIFICATION_EVENTS = { PROVISIONAL: 'agenda.provisional', FINAL: 'agenda.final' } as const;

/** Sends out the provisional and the final agenda (Statutes 37.5), and keeps a copy of each. */
export class AgendaPublications {
  constructor(
    private readonly repo: AgendaRepository,
    private readonly deps: Pick<AppDeps, 'prisma' | 'notifier'>,
    private readonly change: ChangeAgenda,
  ) {}

  async publish(
    eventId: string,
    { stage }: PublishAgendaInput,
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

  async next(
    event: GaEvent,
    agenda: Pick<Agenda, 'isPublished'> | null,
    lastStage: AgendaStage | null,
    now = new Date(),
  ): Promise<NextPublicationDto | null> {
    const { rules, today } = await this.settings(now);
    const startsOn = isoDay(event.startsOn);
    // An assembly that has begun with an agenda that people can see does not need another one.
    if (startsOn && startsOn <= today && agenda?.isPublished) return null;
    return nextPublication(lastStage, startsOn, rules, today);
  }

  /** From the provisional agenda until the final one, and at the latest until the assembly begins. */
  async isAmendable(event: GaEvent, tx?: Tx): Promise<boolean> {
    if (event.archivedAt) return false;
    if ((await this.repo.findLastPublication(event.id, tx))?.stage !== 'PROVISIONAL') return false;
    const { today } = await this.settings(new Date());
    const startsOn = isoDay(event.startsOn);
    return !startsOn || today < startsOn;
  }

  /** Runs once a day. The agenda itself shows the deadline all the time. */
  async remindTeam(now = new Date()): Promise<void> {
    if (!(await isModuleEnabled(this.deps.prisma, 'agenda'))) return;
    const { today } = await this.settings(now);
    for (const event of await this.repo.listEventsAfter(today)) {
      const last = await this.repo.findLastPublication(event.id);
      const next = await this.next(event, null, last?.stage ?? null, now);
      const day = next?.deadline?.day;
      if (!day || !REMINDER_DAYS.some((days) => daysBefore(day, days) === today)) continue;
      await this.deps.notifier.notify(
        {
          event: 'agenda.deadline',
          target: { type: 'agenda', id: event.id },
          title: event.name,
          path: `/agenda?event=${event.id}`,
        },
        await findPeopleWith(this.deps.prisma, ['agenda.manage']),
      );
    }
  }

  private async settings(now: Date): Promise<{ rules: GaRules; today: string }> {
    const stored = await this.repo.storedRules();
    return {
      rules: parseGaRules(stored?.gaRules),
      today: dayIn(stored?.timezone ?? 'UTC', now),
    };
  }
}

/** Which agenda has to go out next, and until when. Null after the final one. */
export function nextPublication(
  lastStage: AgendaStage | null,
  startsOn: string | null,
  rules: Pick<GaRules, 'agendaProvisionalDays' | 'agendaFinalDays'>,
  today: string,
): NextPublicationDto | null {
  if (lastStage === 'FINAL') return null;
  const deadlineOf = (days: number) => {
    if (!startsOn) return null;
    const day = daysBefore(startsOn, days);
    return { day, status: deadlineStatus(day, today) };
  };
  const final = deadlineOf(rules.agendaFinalDays);
  if (lastStage === null && rules.agendaProvisionalDays !== null) {
    const provisional = deadlineOf(rules.agendaProvisionalDays);
    const isMissed = provisional?.status === 'PAST' && final?.status !== 'FAR';
    if (!isMissed) {
      return { stage: 'PROVISIONAL', deadline: provisional, isProvisionalMissed: false };
    }
    return { stage: 'FINAL', deadline: final, isProvisionalMissed: true };
  }
  return { stage: 'FINAL', deadline: final, isProvisionalMissed: false };
}

function deadlineStatus(day: string, today: string): 'FAR' | 'NEAR' | 'PAST' {
  if (day < today) return 'PAST';
  return daysBefore(day, NEAR_DAYS) <= today ? 'NEAR' : 'FAR';
}
