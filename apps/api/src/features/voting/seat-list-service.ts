import {
  type HolderCandidateDto,
  MAX_VOTERS_PER_SESSION,
  type RegisteredVotersDto,
  type SeatListDto,
  type TicketHistoryDto,
  type VoterInput,
  type VotingTicketDto,
  votingWeights,
} from '@ga-app/shared';
import { badRequest, conflict, notFound } from '../../core/errors.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import { buildXlsx } from '../../core/spreadsheet.js';
import type { VotingSession } from '../../generated/prisma/client.js';
import { alreadyVoted, sessionNotFound, ticketNotFound } from './errors.js';
import { holderName, sessionStatus, toTicketDto } from './mappers.js';
import type { VotingNews } from './news.js';
import { totalWeight } from './quorum.js';
import type { SeatOwner, TicketRow, Tx, VotingRepository } from './repository.js';
import { assertMayHoldSeats, holdersOf } from './seat-rules.js';
import { assertUniqueSeats, type VoterRoll, weightCells } from './voter-roll.js';

type Actor = Pick<CurrentUser, 'id'>;

interface SeatList {
  id: string;
  name: string;
  eventId: string | null;
  /** The vote without an event that has this list. */
  session: VotingSession | null;
  owner: SeatOwner;
}

interface HolderChange {
  seat: TicketRow;
  newHolderUserId: string;
  reason: string;
}

/**
 * Who may vote. The votes and roll calls of an event share one list, and copy it when they open. A
 * vote without an event has a list of its own, which nobody can add to once it opened.
 */
export class SeatListService {
  constructor(
    private readonly repo: VotingRepository,
    private readonly news: VotingNews,
  ) {}

  /** By the id of an event or of a vote. A vote of an event leads to the list of the event. */
  private async find(id: string): Promise<SeatList> {
    const session = await this.repo.findSession(id);
    const event = await this.repo.findEvent(session?.eventId ?? id);
    if (event) {
      const owner = { eventId: event.id };
      return { id: event.id, name: event.name, eventId: event.id, session: null, owner };
    }
    if (!session) throw notFound('SEAT_LIST_NOT_FOUND', 'There is no event or vote with this id');
    return { id, name: session.name, eventId: null, session, owner: { sessionId: id } };
  }

  async get(id: string, actor: Actor): Promise<SeatListDto> {
    const list = await this.find(id);
    return {
      id: list.id,
      name: list.name,
      isOfEvent: list.eventId !== null,
      isWeighted: list.session?.isWeighted ?? true,
      seats: (await this.repo.listTickets(list.owner)).map((seat) => toTicketDto(seat, actor.id)),
    };
  }

  /** Holds the lock that a vote needs to open, so that it copies all of a change or nothing. */
  private async change<T>(
    list: SeatList,
    { afterOpening }: { afterOpening: boolean },
    fn: (tx: Tx) => Promise<T>,
  ): Promise<T> {
    const { eventId } = list;
    const result = await (eventId
      ? this.repo.transaction(async (tx) => {
          await this.repo.lockEvent(tx, eventId);
          return fn(tx);
        })
      : this.repo.withLockedSession(list.id, (tx, session) => {
          if (!session) throw sessionNotFound();
          if (!afterOpening && (session.startsAt || session.resultsPublished)) {
            throw conflict('SESSION_LOCKED', 'The seats can no longer be changed after opening');
          }
          const status = sessionStatus(session, new Date());
          if (status === 'ENDED' || status === 'PUBLISHED') {
            throw conflict('SESSION_ENDED', 'The seats can no longer be changed: voting has ended');
          }
          return fn(tx);
        }));
    this.news.listChanged({ eventId, sessionId: list.session?.id ?? null });
    return result;
  }

  async add(id: string, voters: readonly VoterInput[], actor: Actor): Promise<SeatListDto> {
    const list = await this.find(id);
    await this.change(list, { afterOpening: false }, (tx) => this.insert(tx, list, voters));
    return this.get(id, actor);
  }

  private async insert(tx: Tx, list: SeatList, voters: readonly VoterInput[]): Promise<void> {
    const existing = await this.repo.listTickets(list.owner, {}, tx);
    if (existing.length + voters.length > MAX_VOTERS_PER_SESSION) {
      throw badRequest(
        'TOO_MANY_VOTERS',
        `A list can have at most ${MAX_VOTERS_PER_SESSION} seats`,
      );
    }
    assertUniqueSeats(existing, voters);
    const isUnweighted = list.session?.isWeighted === false;
    await this.repo.insertTickets(
      tx,
      list.owner,
      voters.map((voter) => ({
        ...voter,
        weight: isUnweighted ? 1 : voter.weight,
        holderUserId: voter.isGuest ? null : voter.holderUserId,
      })),
    );
    // Checked afterwards, because a seat with only an e-mail address can get its holder just now
    const before = new Set(existing.map((ticket) => ticket.id));
    const seats = await this.repo.listTickets(list.owner, {}, tx);
    const added = seats.filter((ticket) => !before.has(ticket.id));
    await assertMayHoldSeats(tx, list.eventId !== null, holdersOf(added));
    // Somebody who is added during the roll call can still answer it
    for (const session of await this.repo.lockRunning(tx, list.owner, new Date())) {
      if (session.type === 'ROLL_CALL') await this.repo.copyEventSeats(tx, session);
    }
  }

  /** A seat that is on the list already gets the weight in the file and keeps who votes with it. */
  async import(id: string, { voters, areShares }: VoterRoll, actor: Actor): Promise<SeatListDto> {
    assertUniqueSeats([], voters);
    const list = await this.find(id);
    await this.change(list, { afterOpening: false }, async (tx) => {
      const seats = await this.repo.listTickets(list.owner, {}, tx);
      const weights = new Map(voters.map((voter) => [voter.voterIdentifier, voter.weight]));
      const other = seats.find((seat) => !weights.has(seat.voterIdentifier));
      if (areShares && other) {
        throw badRequest(
          'INVALID_FILE',
          `With percentages, the file needs every seat of the list. "${other.label}" is missing.`,
        );
      }
      const known = new Set(seats.map((seat) => seat.voterIdentifier));
      if (list.session?.isWeighted !== false) {
        for (const seat of seats) {
          const weight = weights.get(seat.voterIdentifier);
          if (weight !== undefined) await this.repo.setTicketWeight(tx, seat.id, weight);
        }
      }
      await this.insert(
        tx,
        list,
        voters.filter((voter) => !known.has(voter.voterIdentifier)),
      );
    });
    return this.get(id, actor);
  }

  async copyFrom(id: string, sourceId: string, actor: Actor): Promise<SeatListDto> {
    const source = await this.find(sourceId);
    const seats = (await this.repo.listTickets(source.owner)).filter((seat) => seat.weight > 0);
    if (seats.length === 0) throw badRequest('NO_VOTERS', 'The other list does not have any seats');
    return this.add(id, seats.map(withoutVote), actor);
  }

  /**
   * Gives every National Organisation with the right to vote its seat and its weight. A new seat
   * goes to the confirmed Voting Delegate or proxy. Doing it again keeps the holders, and leaves
   * seats alone that are not of a National Organisation.
   */
  async fillFromOrganisations(id: string, actor: Actor): Promise<SeatListDto> {
    const list = await this.find(id);
    const { eventId } = list;
    if (!eventId) {
      throw badRequest('SESSION_WITHOUT_EVENT', 'Choose the event of this session first');
    }
    await this.change(list, { afterOpening: false }, async (tx) => {
      const organisations = await tx.nationalOrganisation.findMany({ orderBy: { name: 'asc' } });
      const weights = votingWeights(organisations);
      const seats = new Map(
        (await this.repo.listTickets(list.owner, {}, tx)).map((seat) => [
          seat.voterIdentifier,
          seat,
        ]),
      );
      const voters = await this.repo.confirmedVoters(eventId, tx);
      const added: VoterInput[] = [];
      for (const [index, { code, name, hasVotingRight }] of organisations.entries()) {
        const seat = seats.get(code);
        const weight = weights[index] ?? 0;
        if (!hasVotingRight) {
          if (seat) await this.repo.deleteTicket(tx, list.owner, seat.id);
        } else if (seat) {
          await this.repo.setTicketWeight(tx, seat.id, weight);
        } else {
          added.push({
            voterIdentifier: code,
            label: name,
            weight,
            holderUserId: voters.get(code)?.userId ?? null,
            holderEmail: null,
            isGuest: false,
          });
        }
      }
      await this.insert(tx, list, added);
    });
    return this.get(id, actor);
  }

  async remove(id: string, seatId: string, actor: Actor): Promise<SeatListDto> {
    const list = await this.find(id);
    await this.change(list, { afterOpening: false }, async (tx) => {
      if ((await this.repo.deleteTicket(tx, list.owner, seatId)) === 0) throw ticketNotFound();
    });
    return this.get(id, actor);
  }

  /** People a manager can hand a seat to: everybody who has signed in at least once. */
  async findHolderCandidates(query: string): Promise<HolderCandidateDto[]> {
    if (query.trim().length < 2) return [];
    const users = await this.repo.searchMembers(query.trim(), 20);
    return users.map((user) => ({
      id: user.id,
      name: `${user.firstName} ${user.lastName}`.trim(),
      section: user.section,
      country: user.country,
    }));
  }

  // --- Who holds a seat ------------------------------------------------------------------------

  /** `seatId` can also be the copy of the seat in one of the votes of the event. */
  private async findSeat(list: SeatList, seatId: string, tx?: Tx): Promise<TicketRow> {
    const seat = await this.repo.findTicket(list.owner, seatId, tx);
    if (seat) return seat;
    const copy = await this.repo.findTicketRaw(seatId, tx);
    const session = copy?.sessionId ? await this.repo.findSession(copy.sessionId, tx) : null;
    if (!copy || !list.eventId || session?.eventId !== list.eventId) throw ticketNotFound();
    const [original] = await this.repo.listTickets(
      list.owner,
      { voterIdentifier: copy.voterIdentifier },
      tx,
    );
    if (!original) throw ticketNotFound();
    return original;
  }

  async reassign(
    id: string,
    seatId: string,
    input: { newHolderUserId: string; reason: string },
    actor: Actor,
  ): Promise<VotingTicketDto> {
    if (!(await this.repo.userExists(input.newHolderUserId))) {
      throw notFound('USER_NOT_FOUND', 'The new holder has never signed in to this app');
    }
    const list = await this.find(id);
    const tell = await this.change(list, { afterOpening: true }, async (tx) => {
      const seat = await this.findSeat(list, seatId, tx);
      if (seat.votedAt) throw alreadyVoted();
      if (seat.holderUserId === input.newHolderUserId) {
        throw badRequest('SAME_HOLDER', 'This person already holds the seat');
      }
      return this.setHolders(tx, list, [{ seat, ...input }], actor);
    });
    await tell();
    return toTicketDto(await this.findSeat(list, seatId), actor.id);
  }

  /**
   * On the list and in every vote that is open, unless the seat voted there already. Returns what
   * tells people about it, for after the transaction.
   */
  private async setHolders(
    tx: Tx,
    list: SeatList,
    changes: readonly HolderChange[],
    actor: Actor,
  ): Promise<() => Promise<void>> {
    const newHolders = changes.map((change) => change.newHolderUserId);
    await assertMayHoldSeats(tx, list.eventId !== null, newHolders);
    const running = await this.repo.lockRunning(tx, list.owner, new Date());
    const done: Array<{ session: VotingSession; ticketId: string; before: string | null }> = [];
    for (const { seat, newHolderUserId, reason } of changes) {
      if (!(await this.repo.setHolder(tx, seat.id, newHolderUserId))) throw alreadyVoted();
      await this.repo.recordHolderChange(tx, {
        ticketId: seat.id,
        previousHolderUserId: seat.holderUserId,
        newHolderUserId,
        changedByUserId: actor.id,
        reason,
      });
      for (const session of running) {
        const [ticket] = await this.repo.listTickets(
          { sessionId: session.id },
          { voterIdentifier: seat.voterIdentifier },
          tx,
        );
        if (!ticket) continue;
        // The seat of a vote without an event is the one that just changed
        if (ticket.id !== seat.id && !(await this.repo.setHolder(tx, ticket.id, newHolderUserId))) {
          continue;
        }
        done.push({ session, ticketId: ticket.id, before: seat.holderUserId });
      }
    }
    return async () => {
      for (const { session, ticketId, before } of done) {
        const ticket = await this.repo.findTicket({ sessionId: session.id }, ticketId);
        if (ticket) await this.news.seatReassigned(session, ticket, before);
      }
    };
  }

  /** What the confirmed registrations of the event would change. */
  async registeredVoters(id: string): Promise<RegisteredVotersDto> {
    return this.compareWithRegistered(await this.find(id));
  }

  private async compareWithRegistered(list: SeatList, tx?: Tx): Promise<RegisteredVotersDto> {
    const result: RegisteredVotersDto = { changes: [], missing: [], proxies: [] };
    if (!list.eventId) return result;
    const voters = await this.repo.confirmedVoters(list.eventId, tx);
    for (const seat of await this.repo.listTickets(list.owner, {}, tx)) {
      const voter = voters.get(seat.voterIdentifier);
      if (!voter) continue;
      if (!voter.userId) {
        result.missing.push(seat.label);
      } else if (voter.userId !== seat.holderUserId) {
        result.changes.push({
          ticketId: seat.id,
          label: seat.label,
          currentHolder: holderName(seat) ?? seat.holderUserId ?? seat.holderEmail,
          newHolder: voter.name ?? voter.userId,
          newHolderUserId: voter.userId,
          proxyHolder: voter.proxyHolder,
        });
      } else if (voter.proxyHolder) {
        const { voterIdentifier } = seat;
        result.proxies.push({ voterIdentifier, proxyHolder: voter.proxyHolder });
      }
    }
    return result;
  }

  /** Gives the seats of the National Organisations to whoever was registered and confirmed. */
  async assignRegisteredVoters(id: string, actor: Actor): Promise<RegisteredVotersDto> {
    const list = await this.find(id);
    const tell = await this.change(list, { afterOpening: true }, async (tx) => {
      const { changes } = await this.compareWithRegistered(list, tx);
      const seats = new Map(
        (await this.repo.listTickets(list.owner, {}, tx)).map((seat) => [seat.id, seat]),
      );
      return this.setHolders(
        tx,
        list,
        changes.flatMap(({ ticketId, newHolderUserId, proxyHolder }) => {
          const seat = seats.get(ticketId);
          const reason = proxyHolder ? `Proxy: ${proxyHolder}` : 'Voting Delegate';
          return seat ? [{ seat, newHolderUserId, reason }] : [];
        }),
        actor,
      );
    });
    await tell();
    return this.compareWithRegistered(list);
  }

  async history(id: string, seatId: string): Promise<TicketHistoryDto> {
    const seat = await this.findSeat(await this.find(id), seatId);
    const changes = await this.repo.listHolderChanges({ ticketId: seat.id });
    return {
      changes: changes.map((change) => ({
        previousHolderUserId: change.previousHolderUserId,
        newHolderUserId: change.newHolderUserId,
        changedByUserId: change.changedByUserId,
        reason: change.reason,
        changedAt: change.changedAt.toISOString(),
      })),
    };
  }

  /** With the columns of the import, so that somebody can change the file and use it again. */
  async export(id: string): Promise<{ name: string; file: Buffer }> {
    const list = await this.find(id);
    const seats = await this.repo.listTickets(list.owner);
    const total = totalWeight(seats);
    const file = await buildXlsx([
      {
        name: 'Voters',
        header: [
          'voterIdentifier',
          'label',
          'weight',
          'weightPercentage',
          'holderUserId',
          'holderEmail',
          'isGuest',
          'holderName',
        ],
        rows: seats.map((seat, index) => [
          seat.voterIdentifier,
          seat.label,
          ...weightCells(seat.weight, index + 2, total),
          seat.holderUserId,
          seat.holderEmail,
          seat.isGuest,
          holderName(seat),
        ]),
      },
    ]);
    return { name: `${list.name} - voters.xlsx`, file };
  }
}

/** Copies who may vote, never anything about how or whether they voted. */
export function withoutVote(ticket: TicketRow): VoterInput {
  return {
    voterIdentifier: ticket.voterIdentifier,
    label: ticket.label,
    weight: ticket.weight,
    holderUserId: ticket.holderUserId,
    holderEmail: ticket.holderEmail,
    isGuest: ticket.isGuest,
  };
}
