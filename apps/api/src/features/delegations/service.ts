import {
  type DelegationDto,
  type DelegationListDto,
  dayIn,
  daysBefore,
  findOwnOrganisation,
  findVoter,
  type GaRules,
  type OrganisationRef,
  parseGaRules,
  proxiesOverLimit,
  type ReviewDelegationInput,
  type RoleMapping,
  RoleMappingSchema,
  type SaveDelegationInput,
  type UserSummaryDto,
  type VoterChoice,
} from '@ga-app/shared';
import { iso, isoDay } from '../../core/dates.js';
import { fullName, toUserSummary } from '../../core/db/users.js';
import { mayRepresent } from '../../core/delegations.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import { queueEmails, webUrl } from '../../core/mail/notifications.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import type { GaEvent, NationalOrganisation } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import type { DelegationRow, DelegationsRepository } from './repository.js';

const MAX_PEOPLE = 20;

interface Settings {
  rules: GaRules;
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
  submitBy: string | null;
  isOpen: boolean;
  actor: CurrentUser;
}

export class DelegationsService {
  constructor(
    private readonly repo: DelegationsRepository,
    private readonly deps: Pick<AppDeps, 'jobs' | 'logger' | 'env'>,
  ) {}

  async list(eventId: string | undefined, actor: CurrentUser): Promise<DelegationListDto> {
    const settings = await this.settings();
    const event = eventId ? await this.requireEvent(eventId) : await this.repo.findCurrentEvent();
    const context = event && (await this.contextFor(event, settings, actor));
    const rows = context ? await this.repo.list(context.event.id) : [];
    const { maxDelegates, maxProxies, delegationDocumentRequired } = settings.rules;
    return {
      event: event && { id: event.id, name: event.name, startsOn: isoDay(event.startsOn) },
      submitBy: context?.submitBy ?? null,
      isOpen: context?.isOpen ?? false,
      canManage: isTeam(actor),
      ownOrganisation: context?.own ? toRef(context.own) : null,
      maxDelegates,
      maxProxies,
      isDocumentRequired: delegationDocumentRequired,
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
    if (delegateIds.length > settings.rules.maxDelegates) {
      throw badRequest('TOO_MANY_DELEGATES', 'There are more delegates than spots');
    }
    if (voter.proxyOrganisationId) {
      if (voter.proxyOrganisationId === organisationId) {
        throw badRequest('INVALID_PROXY', 'An organisation cannot give a proxy to itself');
      }
      if (!context.organisations.some((entry) => entry.id === voter.proxyOrganisationId)) {
        throw badRequest('INVALID_PROXY', 'The holder has to be an organisation with a vote');
      }
    }
    await this.assertPeople([...delegateIds, voter.proxyUserId], settings);

    const id = await this.repo.withLockedEvent(eventId, async (tx) => {
      const rows = await this.repo.list(eventId, tx);
      const current = rows.find((row) => row.organisationId === organisationId);
      if ((current ? iso(current.updatedAt) : null) !== updatedAt) throw changed();
      await this.assertDocument(documentId, current, context);
      const others = rows.filter((row) => row !== current);
      const taken = others.some((row) =>
        row.delegates.some((delegate) => delegateIds.includes(delegate.userId)),
      );
      if (taken) {
        throw conflict('DELEGATE_ELSEWHERE', 'Somebody is a delegate of another organisation');
      }
      assertProxyLimit(rows, { organisationId, ...voter }, settings.rules.maxProxies);
      return this.repo.save(
        tx,
        { eventId, organisationId },
        {
          ...voter,
          documentId,
          status: isTeam(actor) ? 'CONFIRMED' : 'SUBMITTED',
          reviewNote: null,
          submittedById: actor.id,
          submittedAt: new Date(),
        },
        delegateIds,
      );
    });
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
      if (input.decision === 'CONFIRM') {
        // It was free to be too many while this one was sent back.
        assertProxyLimit(rows, row, settings.rules.maxProxies);
      }
      await this.repo.update(tx, id, {
        status: input.decision === 'CONFIRM' ? 'CONFIRMED' : 'RETURNED',
        reviewNote: input.note || null,
      });
    });
    await this.notifySubmitter(found, input, context);
    return this.describe(id, context);
  }

  async delete(id: string): Promise<void> {
    if (!(await this.repo.delete(id))) throw delegationNotFound();
  }

  // --- Helpers ---------------------------------------------------------------------------------

  private async settings(): Promise<Settings> {
    const config = await this.repo.getConfiguration();
    return {
      rules: parseGaRules(config.gaRules),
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
    const startsOn = isoDay(event.startsOn);
    const submitBy = startsOn && daysBefore(startsOn, settings.rules.delegationSubmitDays);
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
      submitBy,
      isOpen: !event.archivedAt && submitBy !== null && settings.today <= submitBy,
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
      throw conflict('REGISTRATION_CLOSED', 'It is not possible to register (any more)');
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
    { rules, actor }: Context,
  ): Promise<void> {
    if (!documentId) {
      if (rules.delegationDocumentRequired && !isTeam(actor)) {
        throw badRequest('DOCUMENT_REQUIRED', 'Add the signed letter');
      }
      return;
    }
    if (documentId === current?.documentId) return;
    if (!(await this.repo.ownsPrivateFile(documentId, actor.id))) {
      throw badRequest('INVALID_ATTACHMENT', 'Upload the signed letter again');
    }
  }

  private async notifySubmitter(
    row: DelegationRow,
    { decision, note }: ReviewDelegationInput,
    { actor, event }: Context,
  ): Promise<void> {
    if (!row.submittedById || row.submittedById === actor.id) return;
    const user = await this.repo.findAddress(row.submittedById);
    if (!user?.email || !user.emailNotificationsEnabled) return;
    const news =
      decision === 'CONFIRM'
        ? 'The GA team confirmed it.'
        : 'Something has to change before it counts.';
    await queueEmails(this.deps, [
      {
        to: user.email,
        templateKey: 'notify-delegation-reviewed',
        ...(user.preferredLocale ? { locale: user.preferredLocale } : {}),
        variables: {
          user: user.firstName,
          title: event.name,
          detail: [news, note].filter(Boolean).join(' '),
          url: webUrl(this.deps, `/voting/delegates?event=${event.id}`),
        },
      },
    ]);
  }
}

const isTeam = (actor: CurrentUser): boolean => actor.permissions.has('delegations.manage');

const changed = () =>
  conflict('DELEGATION_CHANGED', 'Somebody else changed the registration in the meantime');
const delegationNotFound = () => notFound('DELEGATION_NOT_FOUND', 'Registration not found');

/** What was sent back does not count, so somebody else can use that proxy. */
function assertProxyLimit(rows: readonly DelegationRow[], own: VoterChoice, max: number): void {
  const others = rows.filter(
    (row) => row.organisationId !== own.organisationId && row.status !== 'RETURNED',
  );
  const before = new Set(proxiesOverLimit(others, max));
  const isTooMany = proxiesOverLimit([...others, own], max).some((id) => !before.has(id));
  if (isTooMany) {
    throw conflict('TOO_MANY_PROXIES', `One person would hold more than ${max} proxies`);
  }
}

const isInRegion = (row: DelegationRow, { regions }: Context): boolean =>
  regions.some((region) => region.organisations.some(({ id }) => id === row.organisationId));

/**
 * The team sees everything; others see their own organisation, those in a region they coordinate,
 * and proxies they give or hold.
 */
function isVisible(row: DelegationRow, all: readonly DelegationRow[], context: Context): boolean {
  const { actor, own } = context;
  if (isTeam(actor) || isInRegion(row, context)) return true;
  if (own && [row.organisationId, row.proxyOrganisationId].includes(own.id)) return true;
  if (row.delegates.some((delegate) => delegate.userId === actor.id)) return true;
  const voter = findVoter(row, all);
  return 'userId' in voter && voter.userId === actor.id;
}

const toRef = ({ id, code, name }: NationalOrganisation): OrganisationRef => ({ id, code, name });

function toDto(row: DelegationRow, all: readonly DelegationRow[], context: Context): DelegationDto {
  const { actor, own, isOpen } = context;
  const isOwn = own?.id === row.organisationId;
  const isInvolved = isTeam(actor) || isOwn;
  const voter = findVoter(row, all);
  const holder = all.find((entry) => entry.organisationId === row.proxyOrganisationId);
  const person = row.proxyOrganisationId
    ? holder?.votingDelegate
    : (row.votingDelegate ?? row.proxyPerson);
  // Files are private: the uploader and the team can open them.
  const canOpen = isTeam(actor) || row.submittedById === actor.id;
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
    // A coordinator helps with what has to change, and needs no other names for that.
    reviewNote: isInvolved || isInRegion(row, context) ? row.reviewNote : null,
    submittedBy:
      row.submittedBy && (isInvolved || !isInRegion(row, context))
        ? toUserSummary(row.submittedBy)
        : null,
    submittedAt: iso(row.submittedAt),
    updatedAt: iso(row.updatedAt),
    canEdit: isTeam(actor) || (isOwn && isOpen),
  };
}
