import {
  type AnswerProxyInput,
  type DelegationDto,
  type DelegationLetterQuery,
  type DelegationListDto,
  dayIn,
  findOwnOrganisation,
  findVoter,
  type OrganisationRef,
  type ReviewDelegationInput,
  type RoleMapping,
  RoleMappingSchema,
  type SaveDelegationInput,
  type SignDelegationInput,
  type UserSummaryDto,
  type VoterChoice,
} from '@ga-app/shared';
import { createId } from '@paralleldrive/cuid2';
import { takesRegistrations } from '../../core/current-event.js';
import { iso, isoDay } from '../../core/dates.js';
import { fullName, toUserSummary } from '../../core/db/users.js';
import { mayRepresent } from '../../core/delegations.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import type { SendEmailJob } from '../../core/jobs/queue.js';
import { queueEmails, webUrl } from '../../core/mail/notifications.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import type { GaEvent, NationalOrganisation } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import { makeLetterToSign } from './letter-template.js';
import type { DelegationRow, DelegationsRepository } from './repository.js';
import { loadSeal } from './seal.js';
import { makeSignedLetter, statementOf } from './signed-letter.js';

const MAX_PEOPLE = 20;

interface Settings {
  roleMapping: RoleMapping | undefined;
  /** The day it is now in the time zone of the app. */
  today: string;
}

/** The event, and what the user may do with its registrations. */
interface Context extends Settings {
  event: GaEvent;
  organisations: NationalOrganisation[];
  own: NationalOrganisation | null;
  /** The regions that the user coordinates. The team sees everything without them. */
  regions: { id: string; name: string; organisations: NationalOrganisation[] }[];
  isOpen: boolean;
  /** In the practice GA, what people sign says so. */
  isPractice: boolean;
  actor: CurrentUser;
}

export class DelegationsService {
  constructor(
    private readonly repo: DelegationsRepository,
    private readonly deps: Pick<
      AppDeps,
      'jobs' | 'logger' | 'env' | 'prisma' | 'storage' | 'rehearsal' | 'notifier'
    >,
  ) {}

  async list(eventId: string | undefined, actor: CurrentUser): Promise<DelegationListDto> {
    const settings = await this.settings();
    const event = eventId ? await this.requireEvent(eventId) : await this.repo.findCurrentEvent();
    const context = event && (await this.contextFor(event, settings, actor));
    const rows = context ? await this.repo.list(context.event.id) : [];
    return {
      event: event && { id: event.id, name: event.name, startsOn: isoDay(event.startsOn) },
      isOpen: context?.isOpen ?? false,
      canManage: isTeam(actor),
      ownOrganisation: context?.own ? toRef(context.own) : null,
      organisations: context?.organisations.map(toRef) ?? [],
      regions:
        context?.regions.map(({ id, name, organisations }) => ({
          id,
          name,
          organisations: organisations.map(toRef),
        })) ?? [],
      delegations: context
        ? rows
            .filter((row) => isVisible(row, rows, context))
            .map((row) => toDto(row, rows, context))
        : [],
    };
  }

  async findPeople(query: string): Promise<UserSummaryDto[]> {
    if (query.trim().length < 2) return [];
    const words = query.trim().split(/\s+/).slice(0, 5);
    return (await this.repo.searchPeople(words, MAX_PEOPLE)).map(toUserSummary);
  }

  /** The letter for the legal representative to sign, about the vote as it is in the form. */
  async letter(
    eventId: string,
    { organisationId, proxyOrganisationId, voterId }: DelegationLetterQuery,
  ): Promise<{ name: string; file: Buffer }> {
    const [event, organisations, [person]] = await Promise.all([
      this.requireEvent(eventId),
      this.repo.listVotingOrganisations(),
      voterId ? this.repo.findPeople([voterId]) : [],
    ]);
    const nameOf = (id: string | undefined) => {
      if (!id) return null;
      const organisation = organisations.find((entry) => entry.id === id);
      if (!organisation) throw notFound('ORGANISATION_NOT_FOUND', 'Organisation not found');
      // The letter already says ESN in front of it.
      return organisation.name.replace(/^ESN /, '');
    };
    const organisation = nameOf(organisationId);
    const holder = nameOf(proxyOrganisationId);
    const { name, section } = person ? toUserSummary(person) : { name: null, section: null };
    return {
      name: [event.name, 'Vote Delegation', organisation].filter(Boolean).join(' - '),
      file: await makeLetterToSign({
        event,
        isPractice: this.deps.rehearsal === null,
        organisation,
        voter: holder
          ? `The Voting Delegate of ESN ${holder}`
          : [name, section].filter(Boolean).join(', ') || null,
      }),
    };
  }

  /** What the team enters itself, for example on paper or too late, counts as checked. */
  async save(
    eventId: string,
    organisationId: string,
    input: SaveDelegationInput,
    actor: CurrentUser,
  ): Promise<DelegationDto> {
    const settings = await this.settings();
    const event = await this.requireEvent(eventId);
    const context = await this.contextFor(event, settings, actor);
    this.assertMaySave(organisationId, context);
    if (!context.organisations.some((entry) => entry.id === organisationId)) {
      throw conflict('NO_VOTING_RIGHT', 'This National Organisation does not have a vote');
    }
    const { delegateIds: ids, documentId, updatedAt, ...voter } = input;
    const delegateIds = [...new Set(ids)];
    if (voter.proxyOrganisationId) {
      if (voter.proxyOrganisationId === organisationId) {
        throw badRequest('INVALID_PROXY', 'An organisation cannot give a proxy to itself');
      }
      if (!context.organisations.some((entry) => entry.id === voter.proxyOrganisationId)) {
        throw badRequest('INVALID_PROXY', 'The holder has to be an organisation with a vote');
      }
    }
    await this.assertPeople([...delegateIds, voter.proxyUserId], settings);

    const { id, isAccepted, isNewVoter } = await this.repo.withLockedEvent(eventId, async (tx) => {
      const rows = await this.repo.list(eventId, tx);
      const current = rows.find((row) => row.organisationId === organisationId);
      if ((current ? iso(current.updatedAt) : null) !== updatedAt) throw changed();
      // A signature in the app is only for the text that was signed, and a letter names who votes.
      // The team checks what it enters itself.
      const isOutdated =
        current?.signedAt || (current && !isTeam(actor) && !hasVoter(current, voter));
      const letterId = isOutdated && documentId === current.documentId ? null : documentId;
      await this.assertDocument(letterId, current, context);
      const others = rows.filter((row) => row !== current);
      const taken = others.some((row) =>
        row.delegates.some((delegate) => delegateIds.includes(delegate.userId)),
      );
      if (taken) {
        throw conflict('DELEGATE_ELSEWHERE', 'Somebody is a delegate of another organisation');
      }
      const isSameHolder =
        current?.proxyOrganisationId === voter.proxyOrganisationId &&
        current.proxyUserId === voter.proxyUserId;
      const isAccepted = isSameHolder && current.proxyAnswer === 'ACCEPTED';
      const id = await this.repo.save(
        tx,
        { eventId, organisationId },
        {
          ...voter,
          documentId: letterId,
          signedById: null,
          signedAt: null,
          ...(isAccepted
            ? {}
            : { proxyAnswer: null, proxyAnsweredById: null, proxyAnsweredAt: null }),
          status: isTeam(actor) ? 'CONFIRMED' : 'SUBMITTED',
          reviewNote: null,
          submittedById: actor.id,
          submittedAt: new Date(),
        },
        delegateIds,
      );
      return {
        id,
        isAccepted,
        isNewVoter: current?.votingDelegateId !== voter.votingDelegateId,
      };
    });
    if (!isAccepted) {
      // An earlier holder has nothing to answer any more.
      await this.deps.notifier.forget({ type: 'delegation', id });
      if (!voter.votingDelegateId) await this.askHolder(id, context);
    }
    if (voter.votingDelegateId && isNewVoter) {
      await this.askNewVoter(organisationId, voter.votingDelegateId, context);
    }
    return this.describe(id, context);
  }

  /** The legal representative signs in the app, instead of adding a signed letter. */
  async sign(
    id: string,
    { statement, name }: SignDelegationInput,
    actor: CurrentUser,
  ): Promise<DelegationDto> {
    const found = await this.require(id);
    const context = await this.contextFor(
      await this.requireEvent(found.eventId),
      await this.settings(),
      actor,
    );
    if (context.own?.id !== found.organisationId) {
      throw forbidden('FORBIDDEN', 'You can only sign for your own National Organisation');
    }
    if (!context.isOpen) throw registrationClosed();
    if (statementToSign(found, context) !== statement) throw changed();

    const signedAt = new Date();
    const letter = await makeSignedLetter({
      statement,
      signerName: name,
      signer: toUserSummary(actor),
      signedAt,
      seal: await loadSeal(this.deps),
    });
    const fileId = createId();
    const storageKey = `attachments/private/delegations/${fileId}.pdf`;
    await this.deps.storage.put(storageKey, letter, { contentType: 'application/pdf' });
    try {
      await this.repo.withLockedEvent(found.eventId, async (tx) => {
        const row = (await this.repo.list(found.eventId, tx)).find((entry) => entry.id === id);
        if (!row || statementToSign(row, context) !== statement) throw changed();
        await this.repo.sign(
          tx,
          id,
          {
            id: fileId,
            kind: 'PRIVATE_ATTACHMENT',
            originalName: `delegation-${row.organisation.code}.pdf`,
            mimeType: 'application/pdf',
            extension: 'pdf',
            sizeBytes: letter.length,
            storageKey,
            ownerUserId: actor.id,
          },
          actor.id,
          signedAt,
        );
      });
    } catch (err) {
      await this.deps.storage.delete(storageKey).catch(() => undefined);
      throw err;
    }
    return this.describe(id, context);
  }

  /** Also after the last day to register, because the organisation may have been just in time. */
  async answerProxy(
    id: string,
    { answer }: AnswerProxyInput,
    actor: CurrentUser,
  ): Promise<DelegationDto> {
    const found = await this.require(id);
    const context = await this.contextFor(
      await this.requireEvent(found.eventId),
      await this.settings(),
      actor,
    );
    await this.repo.withLockedEvent(found.eventId, async (tx) => {
      const rows = await this.repo.list(found.eventId, tx);
      const row = rows.find((entry) => entry.id === id);
      if (!row) throw delegationNotFound();
      if (!holdsProxy(row, rows, context)) {
        throw forbidden('FORBIDDEN', 'You can only answer for a proxy that you hold');
      }
      if (!canAnswerProxy(row, rows, context)) throw changed();
      await this.repo.update(tx, id, {
        proxyAnswer: answer,
        proxyAnsweredById: actor.id,
        proxyAnsweredAt: new Date(),
        // The organisation has to choose somebody else.
        ...(answer === 'DECLINED' && { status: 'RETURNED', reviewNote: null }),
      });
    });
    await this.tellAnswer(found, answer === 'ACCEPTED', context);
    return this.describe(id, context);
  }

  async review(
    id: string,
    input: ReviewDelegationInput,
    actor: CurrentUser,
  ): Promise<DelegationDto> {
    const found = await this.require(id);
    const settings = await this.settings();
    const context = await this.contextFor(await this.requireEvent(found.eventId), settings, actor);
    await this.repo.withLockedEvent(found.eventId, async (tx) => {
      const rows = await this.repo.list(found.eventId, tx);
      const row = rows.find((entry) => entry.id === id);
      if (!row || iso(row.updatedAt) !== input.updatedAt) throw changed();
      if (input.decision === 'CONFIRM' && isToSign(row)) {
        throw conflict('NOT_SIGNED', 'The legal representative has not signed it yet');
      }
      await this.repo.update(tx, id, {
        status: input.decision === 'CONFIRM' ? 'CONFIRMED' : 'RETURNED',
        reviewNote: input.note || null,
      });
    });
    const news =
      input.decision === 'RETURN'
        ? 'Something has to change before it counts.'
        : found.votingDelegateId || found.proxyAnswer
          ? 'The GA team confirmed it.'
          : 'The GA team confirmed it. It counts once the holder of the proxy accepts it.';
    await this.notifySubmitter(found, [news, input.note].filter(Boolean).join(' '), context);
    return this.describe(id, context);
  }

  async delete(id: string): Promise<void> {
    if (!(await this.repo.delete(id))) throw delegationNotFound();
    await this.deps.notifier.forget({ type: 'delegation', id });
  }

  // --- Helpers ---------------------------------------------------------------------------------

  private async settings(): Promise<Settings> {
    const config = await this.repo.getConfiguration();
    return {
      roleMapping: RoleMappingSchema.safeParse(config.roleMapping).data,
      today: dayIn(config.timezone, new Date()),
    };
  }

  private async contextFor(
    event: GaEvent,
    settings: Settings,
    actor: CurrentUser,
  ): Promise<Context> {
    const organisations = await this.repo.listVotingOrganisations();
    const regions =
      isTeam(actor) || actor.isBanned ? [] : await this.repo.listCoordinatedRegions(actor.id);
    return {
      ...settings,
      event,
      organisations,
      own:
        (actor.permissions.has('delegations.submit') &&
          findOwnOrganisation(actor, organisations)) ||
        null,
      regions: regions.map(({ id, name, organisations: members }) => ({
        id,
        name,
        organisations: organisations.filter(({ code }) =>
          members.some((member) => member.code === code),
        ),
      })),
      isPractice: this.deps.rehearsal === null,
      isOpen: takesRegistrations(event, settings.today),
      actor,
    };
  }

  private async requireEvent(id: string): Promise<GaEvent> {
    const event = await this.repo.findEvent(id);
    if (!event) throw notFound('EVENT_NOT_FOUND', 'Event not found');
    return event;
  }

  private async require(id: string): Promise<DelegationRow> {
    const row = await this.repo.find(id);
    if (!row) throw delegationNotFound();
    return row;
  }

  private async describe(id: string, context: Context): Promise<DelegationDto> {
    const rows = await this.repo.list(context.event.id);
    const row = rows.find((entry) => entry.id === id);
    if (!row) throw delegationNotFound();
    return toDto(row, rows, context);
  }

  private assertMaySave(organisationId: string, { actor, own, isOpen }: Context): void {
    if (isTeam(actor)) return;
    if (own?.id !== organisationId) {
      throw forbidden('FORBIDDEN', 'You can only register for your own National Organisation');
    }
    if (!isOpen) {
      throw registrationClosed();
    }
  }

  private async assertPeople(ids: readonly (string | null)[], settings: Settings): Promise<void> {
    const unique = [...new Set(ids.filter((id) => id !== null))];
    const people = await this.repo.findPeople(unique);
    if (people.length !== unique.length) {
      throw badRequest('USER_NOT_FOUND', 'Somebody has never signed in to this app');
    }
    const excluded = people.filter((person) => !mayRepresent(person.roles, settings.roleMapping));
    if (excluded.length > 0) {
      throw badRequest(
        'MAY_NOT_REPRESENT',
        `${excluded.map(fullName).join(', ')}: members of the International Board, the Arbitration Board, the Audit Commission and the GA CT cannot represent an organisation`,
      );
    }
  }

  /** Nobody can link the private file of somebody else, and so get to read it. */
  private async assertDocument(
    documentId: string | null,
    current: DelegationRow | undefined,
    { actor }: Context,
  ): Promise<void> {
    if (!documentId || documentId === current?.documentId) return;
    if (!(await this.repo.ownsPrivateFile(documentId, actor.id))) {
      throw badRequest('INVALID_ATTACHMENT', 'Upload the signed letter again');
    }
  }

  /** Whoever holds a proxy has to accept it, so they hear about it in the app and by e-mail. */
  private async askHolder(id: string, context: Context): Promise<void> {
    const rows = await this.repo.list(context.event.id);
    const row = rows.find((entry) => entry.id === id);
    if (!row) return;
    const holder = row.proxyOrganisation;
    const people = holder
      ? [...(await this.repo.findRepresentatives(holder)), votingDelegateOf(holder.id, rows)]
      : [row.proxyUserId];
    await this.ask(row, people, context);
  }

  /** The Voting Delegate of an organisation may be chosen after it was asked to hold a proxy. */
  private async askNewVoter(
    organisationId: string,
    userId: string,
    context: Context,
  ): Promise<void> {
    const waiting = (await this.repo.list(context.event.id)).filter(
      (row) =>
        row.proxyOrganisationId === organisationId && !row.proxyAnswer && row.status !== 'RETURNED',
    );
    for (const row of waiting) await this.ask(row, [userId], context);
  }

  private async ask(
    row: DelegationRow,
    people: readonly (string | null)[],
    context: Context,
  ): Promise<void> {
    const ids = exceptActor(people, context.actor);
    await this.deps.notifier.notify(
      { event: 'delegation.proxyAsked', ...newsAbout(row, context) },
      ids,
    );
    await this.sendEmails(ids, 'notify-proxy-asked', row.organisation.name, context.event);
  }

  /** The team may have entered it, so the national board hears it as well. */
  private async tellAnswer(
    row: DelegationRow,
    isAccepted: boolean,
    context: Context,
  ): Promise<void> {
    const board = await this.repo.findRepresentatives(row.organisation);
    const ids = exceptActor([...board, row.submittedById], context.actor);
    await this.deps.notifier.notify(
      {
        event: isAccepted ? 'delegation.proxyAccepted' : 'delegation.proxyDeclined',
        ...newsAbout(row, context),
      },
      ids,
    );
    const next = context.isOpen
      ? 'Choose somebody else.'
      : 'Registration is closed, so ask the GA team to enter somebody else.';
    await this.sendEmails(
      ids,
      'notify-delegation-reviewed',
      isAccepted
        ? 'The holder of your proxy accepted it.'
        : `The holder of your proxy declined it. ${next}`,
      context.event,
    );
  }

  private async notifySubmitter(
    row: DelegationRow,
    detail: string,
    { actor, event }: Context,
  ): Promise<void> {
    if (!row.submittedById || row.submittedById === actor.id) return;
    await this.sendEmails([row.submittedById], 'notify-delegation-reviewed', detail, event);
  }

  private async sendEmails(
    userIds: readonly string[],
    templateKey: SendEmailJob['templateKey'],
    detail: string,
    event: GaEvent,
  ): Promise<void> {
    const users = await this.repo.findAddresses(userIds);
    await queueEmails(
      this.deps,
      users.map((user) => ({
        to: user.email,
        templateKey,
        ...(user.preferredLocale ? { locale: user.preferredLocale } : {}),
        variables: {
          user: user.firstName,
          title: event.name,
          detail,
          url: webUrl(this.deps, pathOf(event)),
        },
      })),
    );
  }
}

const isTeam = (actor: CurrentUser): boolean => actor.permissions.has('delegations.manage');

/** Everybody once, without who did it, because they know already. */
const exceptActor = (people: readonly (string | null)[], actor: CurrentUser): string[] =>
  [...new Set(people.filter((id) => id !== null))].filter((id) => id !== actor.id);
const pathOf = (event: GaEvent) => `/voting/delegates?event=${event.id}`;
const newsAbout = (row: DelegationRow, { event, actor }: Context) => ({
  target: { type: 'delegation' as const, id: row.id },
  title: `${row.organisation.name}, ${event.name}`,
  path: pathOf(event),
  actorId: actor.id,
});

const changed = () =>
  conflict('DELEGATION_CHANGED', 'Somebody else changed the registration in the meantime');
const registrationClosed = () =>
  conflict('REGISTRATION_CLOSED', 'It is not possible to register (any more)');
const delegationNotFound = () => notFound('DELEGATION_NOT_FOUND', 'Registration not found');

/** Without a letter it waits for a signature in the app, and the team cannot confirm it yet. */
const isToSign = (row: DelegationRow): boolean => row.status === 'SUBMITTED' && !row.document;

const hasVoter = (row: DelegationRow, voter: Omit<VoterChoice, 'organisationId'>): boolean =>
  row.votingDelegateId === voter.votingDelegateId &&
  row.proxyOrganisationId === voter.proxyOrganisationId &&
  row.proxyUserId === voter.proxyUserId;

/** Null also when the account of the voter was deleted, because then there is nobody to name. */
const statementToSign = (row: DelegationRow, context: Context): string | null =>
  isToSign(row) && (row.votingDelegate || row.proxyOrganisation || row.proxyPerson)
    ? statementOf(row, context.event, context.isPractice)
    : null;

const votingDelegateOf = (
  organisationId: string | null,
  rows: readonly DelegationRow[],
): string | null =>
  rows.find((row) => row.organisationId === organisationId)?.votingDelegateId ?? null;

/** The person, or for another organisation its national board and its Voting Delegate. */
const holdsProxy = (
  row: DelegationRow,
  all: readonly DelegationRow[],
  { actor, own }: Context,
): boolean =>
  row.proxyUserId === actor.id ||
  own?.id === row.proxyOrganisationId ||
  votingDelegateOf(row.proxyOrganisationId, all) === actor.id;

const canAnswerProxy = (
  row: DelegationRow,
  all: readonly DelegationRow[],
  context: Context,
): boolean =>
  holdsProxy(row, all, context) &&
  !row.proxyAnswer &&
  row.status !== 'RETURNED' &&
  !context.event.archivedAt;

const isInRegion = (row: DelegationRow, { regions }: Context): boolean =>
  regions.some((region) => region.organisations.some(({ id }) => id === row.organisationId));

/**
 * The team sees everything; others see their own organisation, those in a region they coordinate,
 * and proxies they give or hold.
 */
function isVisible(row: DelegationRow, all: readonly DelegationRow[], context: Context): boolean {
  const { actor, own } = context;
  if (isTeam(actor) || isInRegion(row, context)) return true;
  if (own?.id === row.organisationId || holdsProxy(row, all, context)) return true;
  if (row.delegates.some((delegate) => delegate.userId === actor.id)) return true;
  return row.votingDelegateId === actor.id;
}

const toRef = ({ id, code, name }: NationalOrganisation): OrganisationRef => ({ id, code, name });

function toDto(row: DelegationRow, all: readonly DelegationRow[], context: Context): DelegationDto {
  const { actor, own, isOpen } = context;
  const isOwn = own?.id === row.organisationId;
  const isInvolved = isTeam(actor) || isOwn;
  // A coordinator of a region sees who votes, but not who sent, signed or accepted something.
  const canSeeNames = isInvolved || !isInRegion(row, context);
  const voter = findVoter(row, all);
  const holder = all.find((entry) => entry.organisationId === row.proxyOrganisationId);
  const person = row.proxyOrganisationId
    ? holder?.votingDelegate
    : (row.votingDelegate ?? row.proxyPerson);
  // Files are private: the team can open them, and who uploaded or signed them.
  const canOpen = isTeam(actor) || row.document?.ownerUserId === actor.id;
  return {
    id: row.id,
    organisation: toRef(row.organisation),
    status: row.status,
    delegates: row.delegates.map((delegate) => toUserSummary(delegate.user)),
    votingDelegate: row.votingDelegate && toUserSummary(row.votingDelegate),
    proxyOrganisation: row.proxyOrganisation && toRef(row.proxyOrganisation),
    proxyPerson: row.proxyPerson && toUserSummary(row.proxyPerson),
    voter: 'userId' in voter && person ? toUserSummary(person) : null,
    problem: 'problem' in voter ? voter.problem : null,
    document:
      row.document && isInvolved
        ? {
            id: row.document.id,
            name: row.document.originalName,
            url: canOpen ? `/api/v1/media/attachments/${row.document.id}` : null,
          }
        : null,
    isToSign: isToSign(row),
    statement: isOwn && isOpen ? statementToSign(row, context) : null,
    signedBy: canSeeNames && row.signedBy ? toUserSummary(row.signedBy) : null,
    signedAt: canSeeNames ? iso(row.signedAt) : null,
    proxyAcceptedBy:
      canSeeNames && row.proxyAnswer === 'ACCEPTED' && row.proxyAnsweredBy
        ? toUserSummary(row.proxyAnsweredBy)
        : null,
    proxyAcceptedAt:
      canSeeNames && row.proxyAnswer === 'ACCEPTED' ? iso(row.proxyAnsweredAt) : null,
    canAnswerProxy: canAnswerProxy(row, all, context),
    reviewNote: isInvolved || isInRegion(row, context) ? row.reviewNote : null,
    submittedBy: canSeeNames && row.submittedBy ? toUserSummary(row.submittedBy) : null,
    submittedAt: iso(row.submittedAt),
    updatedAt: iso(row.updatedAt),
    canEdit: isTeam(actor) || (isOwn && isOpen),
  };
}
