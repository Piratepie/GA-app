import type {
  BallotChoice,
  CreateVotingSessionPayload,
  VoterRollDto,
  VotingSessionDto,
} from '@ga-app/shared';
import type { ApiClient } from './api-client.js';

export const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

interface SeatInput {
  voterIdentifier: string;
  label: string;
  weight?: number;
  holderUserId?: string | null;
  holderEmail?: string | null;
  isGuest?: boolean;
}

async function expectOk<T>(result: Promise<{ status: number; body: T }>): Promise<T> {
  const { status, body } = await result;
  if (status >= 300) throw new Error(`Setup failed with ${status}: ${JSON.stringify(body)}`);
  return body;
}

/** A published session with one approve/reject ballot and the given seats, optionally started. */
export async function createVote(
  admin: ApiClient,
  options: {
    type?: CreateVotingSessionPayload['type'];
    seats?: SeatInput[];
    isWeighted?: boolean;
    scrutineers?: string[];
    start?: boolean;
  } = {},
): Promise<VotingSessionDto> {
  const { type = 'FORM_SECRET', seats = [], start = true } = options;
  const { id } = await expectOk(
    admin<VotingSessionDto>('POST', '/voting-sessions', {
      name: 'Budget 2027',
      type,
      isWeighted: options.isWeighted ?? false,
      scrutineers: options.scrutineers ?? [],
      publishedSince: new Date(Date.now() - 1000).toISOString(),
    }),
  );
  if (type !== 'ROLL_CALL') {
    await expectOk(
      admin('PUT', `/voting-sessions/${id}/ballots`, {
        ballots: [
          { text: 'Approve the budget?', majorityType: 'SIMPLE', options: ['Approve', 'Reject'] },
        ],
      }),
    );
  }
  if (seats.length > 0) {
    await expectOk(admin<VoterRollDto>('POST', `/voting-sessions/${id}/voters`, { voters: seats }));
  }
  if (start) {
    await expectOk(admin('POST', `/voting-sessions/${id}/start`, { endsAt: inMinutes(30) }));
  }
  return expectOk(admin<VotingSessionDto>('GET', `/voting-sessions/${id}`));
}

/** Votes for option `index` on every ballot; -1 abstains. */
export function choicesFor(session: VotingSessionDto, index: number): BallotChoice[] {
  return session.ballots.map((ballot) => ({
    ballotId: ballot.id,
    optionId: ballot.options[index]?.id ?? null,
  }));
}

export function seatOf(session: VotingSessionDto, voterIdentifier: string): string {
  const ticket = session.tickets.find((seat) => seat.voterIdentifier === voterIdentifier);
  if (!ticket) throw new Error(`No seat ${voterIdentifier}`);
  return ticket.id;
}
