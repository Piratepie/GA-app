import {
  type DecideProposalInput,
  dayIn,
  deadlineTypeOf,
  findMajority,
  type GaRules,
  type Majority,
  type NotificationEvent,
  type ProposalDeadline,
  type ProposalDto,
  type ProposalListDto,
  type ProposalSummaryDto,
  parseGaRules,
  parseMajorities,
  proposalDeadlines,
  proposalMajority,
  proposalQuorum,
  type ReviewProposalInput,
  RoleMappingSchema,
  resolveAppRoles,
  type SubmitProposalInput,
  type UpdateProposalInput,
} from '@ga-app/shared';
import { iso, isoDay } from '../../core/dates.js';
import { toLink } from '../../core/db/links.js';
import { proposalReference } from '../../core/db/proposals.js';
import { toUserSummary } from '../../core/db/users.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import { queueEmails, webUrl } from '../../core/mail/notifications.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import type { GaEvent } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import type { ProposalRow, ProposalSummaryRow, ProposalsRepository } from './repository.js';

const BOARD_NAME = 'International Board';

interface Settings {
  rules: GaRules;
  majorities: Majority[];
  /** The day it is now in the time zone of the app. */
  today: string;
  isBoard: boolean;
}

export class ProposalsService {
  constructor(
    private readonly repo: ProposalsRepository,
    private readonly deps: Pick<
      AppDeps,
      'badges' | 'jobs' | 'logger' | 'env' | 'statistics' | 'notifier'
    >,
  ) {}

  async list(eventId: string | undefined, actor: CurrentUser): Promise<ProposalListDto> {
    const settings = await this.settingsFor(actor);
    const event = eventId ? await this.requireEvent(eventId) : await this.repo.findCurrentEvent();
    const canManage = actor.permissions.has('proposals.manage');
    const rows = event ? await this.repo.list(event.id, canManage ? null : actor.id) : [];
    return {
      event: event && { id: event.id, name: event.name, startsOn: isoDay(event.startsOn) },
      canManage,
      canSubmit: actor.permissions.has('proposals.submit'),
      isBoard: settings.isBoard,
      organisation: organisationOf(actor),
      deadlines: event ? deadlinesOf(event, settings) : [],
      proposals: rows.map((row) => toSummary(row, actor)),
    };
  }

  async get(id: string, actor: CurrentUser): Promise<ProposalDto> {
    const [row, settings] = await Promise.all([this.require(id, actor), this.settingsFor(actor)]);
    return toDto(row, actor, settings);
  }

  /** For somebody who opens a proposal, and not for the answer to a change. */
  async read(id: string, actor: CurrentUser): Promise<ProposalDto> {
    const proposal = await this.get(id, actor);
    if (proposal.status === 'PUBLISHED') {
      await this.deps.statistics.recordRead('PROPOSALS', id, actor);
    }
    return proposal;
  }

  /** The team can also enter what came in late or on paper. */
  async submit(input: SubmitProposalInput, actor: CurrentUser): Promise<ProposalDto> {
    const canManage = actor.permissions.has('proposals.manage');
    const [event, settings, parent] = await Promise.all([
      this.requireEvent(input.eventId),
      this.settingsFor(actor),
      input.parentId ? this.require(input.parentId, actor) : null,
    ]);
    if (input.proposerName && !canManage) {
      throw forbidden('FORBIDDEN', 'Only the team can submit for somebody else');
    }
    if (input.proposer === 'BOARD' && !settings.isBoard && !canManage) {
      throw forbidden('FORBIDDEN', 'Only the International Board can submit for the board');
    }
    if (parent && (parent.eventId !== event.id || !isAmendable(parent))) {
      throw conflict('PROPOSAL_NOT_AMENDABLE', 'This proposal cannot be amended (any more)');
    }

    const kind = parent?.kind ?? input.kind;
    const type = deadlineTypeOf({ kind, proposer: input.proposer, isAmendment: parent !== null });
    if (!canManage && !isOpen(event, settings, type)) throw deadlinePassed();

    const currentText = parent?.proposedText ?? input.currentText;
    assertChangesSomething(currentText, input.proposedText);
    const id = await this.repo.create({
      eventId: event.id,
      parentId: parent?.id ?? null,
      kind,
      title: input.title,
      rationale: input.rationale,
      currentText,
      proposedText: input.proposedText,
      proposer: input.proposer,
      proposerName:
        input.proposerName ?? (input.proposer === 'BOARD' ? BOARD_NAME : organisationOf(actor)),
      submittedById: actor.id,
    });
    return this.get(id, actor);
  }

  /** Until it is published. What was returned can still be changed after the deadline. */
  async update(id: string, input: UpdateProposalInput, actor: CurrentUser): Promise<ProposalDto> {
    const [row, settings] = await Promise.all([this.require(id, actor), this.settingsFor(actor)]);
    if (row.submittedById !== actor.id) {
      throw forbidden('FORBIDDEN', 'You can only change your own proposals');
    }
    if (!isEditable(row, actor, settings)) {
      throw row.status === 'SUBMITTED' ? deadlinePassed() : changed();
    }
    const currentText = row.parentId ? row.currentText : input.currentText;
    assertChangesSomething(currentText, input.proposedText);
    await this.save(row, { ...input, currentText, status: 'SUBMITTED' });
    return this.get(id, actor);
  }

  async withdraw(id: string, actor: CurrentUser): Promise<ProposalDto> {
    const row = await this.require(id, actor);
    if (row.submittedById !== actor.id && !actor.permissions.has('proposals.manage')) {
      throw forbidden('FORBIDDEN', 'You can only withdraw your own proposals');
    }
    if (row.outcome) {
      throw conflict('PROPOSAL_DECIDED', 'The assembly has already decided on this proposal');
    }
    await this.save(row, { status: 'WITHDRAWN' });
    if (row.status === 'PUBLISHED') {
      // Others cannot open it any more, so this leads to the list.
      const path = `/proposals?event=${row.eventId}`;
      await this.notifyFollowers(row, 'proposal.withdrawn', actor, path);
    }
    return this.get(id, actor);
  }

  async review(id: string, input: ReviewProposalInput, actor: CurrentUser): Promise<ProposalDto> {
    const row = await this.require(id, actor);
    if (row.status !== 'SUBMITTED' || iso(row.updatedAt) !== input.updatedAt) throw changed();
    if (input.decision === 'PUBLISH') {
      if (!(await this.repo.publish(row, input.note || null, new Date()))) throw changed();
      await this.deps.badges.awardIfEligible(row.submittedById, 'LAWMAKER');
      if (row.parent) await this.notifyFollowers(row.parent, 'proposal.amended', actor);
    } else {
      await this.save(row, { status: 'RETURNED', reviewNote: input.note });
    }
    await this.notifySubmitter(row, input, actor);
    return this.get(id, actor);
  }

  async decide(id: string, input: DecideProposalInput, actor: CurrentUser): Promise<ProposalDto> {
    const row = await this.require(id, actor);
    if (row.status !== 'PUBLISHED') {
      throw conflict('PROPOSAL_NOT_PUBLISHED', 'Publish the proposal first');
    }
    if (input.votingSessionId && !(await this.repo.votingSessionExists(input.votingSessionId))) {
      throw badRequest('LINK_NOT_FOUND', 'The linked vote does not exist any more');
    }
    await this.save(row, input);
    await this.deps.badges.awardIfEligible(row.submittedById, 'CHANGE_MAKER');
    if (input.outcome && input.outcome !== row.outcome) {
      const event = input.outcome === 'ADOPTED' ? 'proposal.adopted' : 'proposal.rejected';
      await this.notifyFollowers(row, event, actor);
      if (row.parent) await this.notifyFollowers(row.parent, 'proposal.amendmentDecided', actor);
    }
    return this.get(id, actor);
  }

  async delete(id: string, actor: CurrentUser): Promise<void> {
    const row = await this.require(id, actor);
    if (!(await this.repo.deleteUnpublished(row))) {
      throw conflict('PROPOSAL_PUBLISHED', 'A published proposal stays on record. Withdraw it.');
    }
  }

  // --- Helpers ---------------------------------------------------------------------------------

  private async settingsFor(actor: CurrentUser): Promise<Settings> {
    const config = await this.repo.getConfiguration();
    const mapping = RoleMappingSchema.safeParse(config.roleMapping).data;
    return {
      rules: parseGaRules(config.gaRules),
      majorities: parseMajorities(config.majorities),
      today: dayIn(config.timezone, new Date()),
      isBoard: resolveAppRoles(actor.roles, mapping).includes('INTERNATIONAL_BOARD'),
    };
  }

  private async requireEvent(id: string): Promise<GaEvent> {
    const event = await this.repo.findEvent(id);
    if (!event) throw notFound('EVENT_NOT_FOUND', 'Event not found');
    return event;
  }

  /** Something that is not published does not exist for others. */
  private async require(id: string, actor: CurrentUser): Promise<ProposalRow> {
    const row = await this.repo.find(id);
    if (!row || !isVisible(row, actor)) {
      throw notFound('PROPOSAL_NOT_FOUND', 'Proposal not found');
    }
    return row;
  }

  private async save(
    row: ProposalRow,
    data: Parameters<ProposalsRepository['update']>[1],
  ): Promise<void> {
    if (!(await this.repo.update(row, data))) throw changed();
  }

  private notifyFollowers(
    { id, title }: Pick<ProposalRow, 'id' | 'title'>,
    event: NotificationEvent,
    actor: CurrentUser,
    path = `/proposals/${id}`,
  ): Promise<void> {
    const target = { type: 'proposal' as const, id };
    return this.deps.notifier.notifyFollowers({ event, target, title, path, actorId: actor.id });
  }

  private async notifySubmitter(
    row: ProposalRow,
    { decision, note }: ReviewProposalInput,
    actor: CurrentUser,
  ): Promise<void> {
    if (row.submittedById === actor.id) return;
    const user = await this.repo.findAddress(row.submittedById);
    if (!user?.email || !user.emailNotificationsEnabled) return;
    const news =
      decision === 'PUBLISH' ? 'It is published.' : 'It has to be changed before it is published.';
    await queueEmails(this.deps, [
      {
        to: user.email,
        templateKey: 'notify-proposal-reviewed',
        ...(user.preferredLocale ? { locale: user.preferredLocale } : {}),
        variables: {
          user: user.firstName,
          title: row.title,
          detail: [news, note].filter(Boolean).join(' '),
          url: webUrl(this.deps, `/proposals/${row.id}`),
        },
      },
    ]);
  }
}

const deadlinePassed = () =>
  conflict('PROPOSAL_DEADLINE_PASSED', 'It is not possible to submit this (any more)');
const changed = () =>
  conflict('PROPOSAL_CHANGED', 'Somebody else changed the proposal in the meantime');

/** National boards submit for their country. */
function organisationOf(user: CurrentUser): string {
  return user.country || user.section || user.id;
}

function assertChangesSomething(currentText: string, proposedText: string): void {
  if (currentText === proposedText) {
    throw badRequest('NOTHING_PROPOSED', 'The proposed text is the same as the current text');
  }
}

function deadlinesOf(event: GaEvent, { rules, today }: Settings): ProposalDeadline[] {
  const startsOn = isoDay(event.startsOn);
  return startsOn ? proposalDeadlines(startsOn, rules, today) : [];
}

function isOpen(event: GaEvent, settings: Settings, type: ProposalDeadline['type']): boolean {
  if (event.archivedAt) return false;
  return deadlinesOf(event, settings).some((entry) => entry.type === type && entry.isOpen);
}

const isVisible = (
  row: Pick<ProposalRow, 'status' | 'submittedById'>,
  actor: CurrentUser,
): boolean =>
  row.status === 'PUBLISHED' ||
  row.submittedById === actor.id ||
  actor.permissions.has('proposals.manage');

/** An amendment to an amendment would make the order of voting unclear. */
const isAmendable = (row: ProposalRow): boolean =>
  row.status === 'PUBLISHED' && row.parentId === null && row.outcome === null;

function isEditable(row: ProposalRow, actor: CurrentUser, settings: Settings): boolean {
  if (row.submittedById !== actor.id) return false;
  if (row.status === 'RETURNED') return true;
  if (row.status !== 'SUBMITTED') return false;
  const type = deadlineTypeOf({ ...row, isAmendment: row.parentId !== null });
  return actor.permissions.has('proposals.manage') || isOpen(row.event, settings, type);
}

function toSummary(row: ProposalSummaryRow, actor: CurrentUser): ProposalSummaryDto {
  return {
    id: row.id,
    reference: proposalReference(row),
    parentId: row.parentId,
    kind: row.kind,
    title: row.title,
    proposer: row.proposer,
    proposerName: row.proposerName,
    status: row.status,
    outcome: row.outcome,
    isOwn: row.submittedById === actor.id,
    submittedAt: iso(row.submittedAt),
  };
}

function toDto(row: ProposalRow, actor: CurrentUser, settings: Settings): ProposalDto {
  const canManage = actor.permissions.has('proposals.manage');
  const isOwn = row.submittedById === actor.id;
  const isAmendment = row.parentId !== null;
  return {
    ...toSummary(row, actor),
    event: { id: row.event.id, name: row.event.name },
    submittedBy: toUserSummary(row.submittedBy),
    rationale: row.rationale,
    currentText: row.currentText,
    proposedText: row.proposedText,
    reviewNote: isOwn || canManage ? row.reviewNote : null,
    publishedAt: iso(row.publishedAt),
    updatedAt: iso(row.updatedAt),
    canManage,
    canEdit: isEditable(row, actor, settings),
    canAmend:
      isAmendable(row) &&
      (canManage ||
        (actor.permissions.has('proposals.submit') && isOpen(row.event, settings, 'AMENDMENT'))),
    votingSession: toLink(row.votingSession, actor.permissions.has('voting.view'), new Date()),
    majority: findMajority(
      settings.majorities,
      proposalMajority({ kind: row.kind, isAmendment }, settings.rules),
    ),
    quorumRule: proposalQuorum(row.kind),
    parent: row.parent && isVisible(row.parent, actor) ? toSummary(row.parent, actor) : null,
    amendments: row.amendments
      .filter((amendment) => isVisible(amendment, actor))
      .map((amendment) => toSummary(amendment, actor)),
  };
}
