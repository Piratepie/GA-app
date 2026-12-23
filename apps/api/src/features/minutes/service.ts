import { dayIn, daysBefore, parseGaRules } from '@ga-app/shared';
import { isoDay } from '../../core/dates.js';
import { toLink } from '../../core/db/links.js';
import { proposalReference } from '../../core/db/proposals.js';
import { toUserSummary } from '../../core/db/users.js';
import { notFound } from '../../core/errors.js';
import { webUrl } from '../../core/mail/notifications.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import { buildDocx } from '../../core/word.js';
import type { UsersOriginDisplay } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import {
  type MinutesItem,
  type MinutesProposal,
  type MinutesVote,
  minutesBlocks,
} from './document.js';
import type { MinutesEvent, MinutesRepository } from './repository.js';

export type VoteRecordsReader = (
  eventId: string,
) => Promise<Array<MinutesVote & { isVisible: boolean }>>;

type ItemRow = MinutesEvent['agendaItems'][number];
type ProposalRow = MinutesEvent['proposals'][number];

export class MinutesService {
  constructor(
    private readonly repo: MinutesRepository,
    private readonly listVotes: VoteRecordsReader,
    private readonly deps: Pick<AppDeps, 'env'>,
  ) {}

  async draft(eventId: string, actor: CurrentUser): Promise<{ name: string; file: Buffer }> {
    const event = await this.repo.findEvent(eventId);
    if (!event) throw notFound('EVENT_NOT_FOUND', 'Event not found');
    const [config, votes] = await Promise.all([
      this.repo.getConfiguration(),
      this.listVotes(eventId),
    ]);
    const now = new Date();
    const dayOf = (moment: Date) => dayIn(config.timezone, moment);
    const days = [
      isoDay(event.startsOn),
      ...event.agendaItems.map((item) => item.startsAt && dayOf(item.startsAt)),
    ]
      .filter((day) => day !== null)
      .sort();
    const lastDay = days.at(-1) ?? null;
    const canSeeTopicDrafts = actor.permissions.has('topics.manage');

    const blocks = minutesBlocks({
      eventName: event.name,
      firstDay: days[0] ?? null,
      lastDay,
      sendBy: lastDay && daysBefore(lastDay, -parseGaRules(config.gaRules).minutesDays),
      madeOn: dayOf(now),
      seatName: config.votingEntityLabel,
      items: event.agendaItems.map((item): MinutesItem => {
        const topic = toLink(item.topic, canSeeTopicDrafts, now);
        return {
          id: item.id,
          title: item.title,
          description: item.description,
          day: item.startsAt && dayOf(item.startsAt),
          isDone: item.doneAt !== null,
          proposalId: item.proposalId,
          voteId: item.votingSessionId,
          topic: topic?.name
            ? { name: topic.name, url: webUrl(this.deps, `/topics/${topic.id}`) }
            : null,
          speakers: item.speakers.map((row) => toSpeaker(row, config.usersOriginDisplay)),
        };
      }),
      proposals: event.proposals
        .filter((row) => row.parentId === null)
        .map((row) => ({ ...toProposal(row), amendments: row.amendments.map(toProposal) })),
      votes: votes.filter((vote) => vote.isVisible || actor.permissions.has('voting.view')),
    });
    const file = await buildDocx({
      title: `Minutes: ${event.name}`,
      footer: `Minutes of ${event.name}`,
      blocks,
    });
    return { name: `${event.name} - draft minutes.docx`, file };
  }
}

function toSpeaker(
  row: ItemRow['speakers'][number],
  display: UsersOriginDisplay,
): MinutesItem['speakers'][number] {
  const user = row.user && toUserSummary(row.user);
  const origins = {
    country: [user?.country],
    section: [user?.section],
    both: [user?.section, user?.country],
  }[display];
  return {
    name: user?.name ?? row.guestName ?? '',
    origin: origins.filter(Boolean).join(', '),
    type: row.type,
  };
}

function toProposal(
  row: Omit<ProposalRow, 'amendments' | 'parentId'>,
): Omit<MinutesProposal, 'amendments'> {
  return {
    id: row.id,
    name: [proposalReference(row), row.title].filter(Boolean).join(': '),
    proposerName: row.proposerName,
    result: row.status === 'WITHDRAWN' ? 'WITHDRAWN' : row.outcome,
    voteId: row.votingSessionId,
  };
}
