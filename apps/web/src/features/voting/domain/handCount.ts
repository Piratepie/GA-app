import type { VotingResultsDto, VotingSessionDto } from '@ga-app/shared';
import { ABSTAIN } from './abstain';

/** Ballot id to option id to what somebody typed. It is text, so that a field can be empty. */
export type Counts = Record<string, Record<string, string>>;
/** Seat id to option id (or ABSTAIN). A seat that is missing did not vote. */
export type SeatChoiceMap = Readonly<Record<string, string>>;

type Session = {
  tickets: readonly Pick<VotingSessionDto['tickets'][number], 'id'>[];
  ballots: readonly {
    id: string;
    options: readonly Pick<VotingSessionDto['ballots'][number]['options'][number], 'id'>[];
  }[];
};

export function countsFrom(results: Pick<VotingResultsDto, 'ballots'>): Counts {
  return Object.fromEntries(
    results.ballots.map((ballot) => [
      ballot.ballotId,
      {
        ...Object.fromEntries(
          ballot.options.map((option) => [option.optionId, String(option.weight)]),
        ),
        [ABSTAIN]: String(ballot.abstainWeight),
      },
    ]),
  );
}

export function seatChoicesFrom(
  results: Pick<VotingResultsDto, 'ballots'>,
): Record<string, SeatChoiceMap> {
  return Object.fromEntries(
    results.ballots.map((ballot) => [
      ballot.ballotId,
      Object.fromEntries(
        Object.entries(ballot.seatChoices ?? {}).map(([seat, option]) => [seat, option ?? ABSTAIN]),
      ),
    ]),
  );
}

/** Seats can be removed on the Voters tab while the count is still open. */
const seatsOf = (session: Session) => new Set(session.tickets.map(({ id }) => id));

/** One number for each option, and who took part. */
export function countTogether(session: Session, counts: Counts, present: ReadonlySet<string>) {
  const seats = seatsOf(session);
  return {
    participantSeatIds: [...present].filter((id) => seats.has(id)),
    ballotCounts: session.ballots.map((ballot) => {
      const countOf = (key: string) => Number(counts[ballot.id]?.[key] || 0);
      return {
        ballotId: ballot.id,
        optionWeights: Object.fromEntries(ballot.options.map(({ id }) => [id, countOf(id)])),
        abstainWeight: countOf(ABSTAIN),
      };
    }),
  };
}

/** The server adds up the choices, and marks everybody with a choice as taking part. */
export function countPerSeat(session: Session, choices: Record<string, SeatChoiceMap>) {
  const seats = seatsOf(session);
  return {
    participantSeatIds: [],
    ballotCounts: session.ballots.map((ballot) => ({
      ballotId: ballot.id,
      seatChoices: Object.fromEntries(
        Object.entries(choices[ballot.id] ?? {})
          .filter(([seat]) => seats.has(seat))
          .map(([seat, option]) => [seat, option === ABSTAIN ? null : option]),
      ),
    })),
  };
}
