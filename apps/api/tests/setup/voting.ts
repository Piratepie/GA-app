import {
  type BallotChoice,
  type CreateVotingSessionPayload,
  ROLL_CALL_QR_WINDOW_SECONDS,
  type SeatListDto,
  type VotingSessionDto,
} from '@ga-app/shared';
import { issueQrCode } from '../../src/features/voting/roll-call-qr.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import type { ApiClient } from './api-client.js';
import { expectOk } from './expect-ok.js';

export const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

interface SeatInput {
  voterIdentifier: string;
  label: string;
  weight?: number;
  holderUserId?: string | null;
  holderEmail?: string | null;
  isGuest?: boolean;
}

/**
 * A published session with one approve/reject ballot, open unless `start` is false. The seats go on
 * the list of the event if there is one, which has to be empty then.
 */
export async function createVote(
  admin: ApiClient,
  options: {
    type?: CreateVotingSessionPayload['type'];
    seats?: SeatInput[];
    isWeighted?: boolean;
    eventId?: string;
    start?: boolean;
  } = {},
): Promise<VotingSessionDto> {
  const { type = 'FORM_SECRET', seats = [], start = true } = options;
  const { id } = await expectOk(
    admin<VotingSessionDto>('POST', '/voting-sessions', {
      name: 'Budget 2027',
      type,
      isWeighted: options.isWeighted ?? false,
      eventId: options.eventId ?? null,
      publishedSince: new Date(Date.now() - 1000).toISOString(),
    }),
  );
  if (type !== 'ROLL_CALL') {
    await expectOk(
      admin('PUT', `/voting-sessions/${id}/ballots`, {
        ballots: [
          {
            text: 'Approve the budget?',
            majorityType: 'SIMPLE',
            isApproval: true,
            options: ['Approve', 'Reject'],
          },
        ],
      }),
    );
  }
  if (seats.length > 0) {
    const list = options.eventId ?? id;
    await expectOk(admin<SeatListDto>('POST', `/seat-lists/${list}/seats`, { voters: seats }));
  }
  if (start) {
    const end = type.startsWith('FORM_') ? { endsAt: inMinutes(30) } : {};
    await expectOk(admin('POST', `/voting-sessions/${id}/start`, end));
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

/** What somebody in the room sends: the QR code they scanned, and the number that came after it. */
export async function readCheckInCode(prisma: PrismaClient, sessionId: string) {
  const { rollCallQrSecret } = await prisma.votingSession.findUniqueOrThrow({
    where: { id: sessionId },
  });
  if (!rollCallQrSecret) throw new Error(`${sessionId} is not a roll call`);
  const now = Date.now();
  const scannedAt = new Date(now - ROLL_CALL_QR_WINDOW_SECONDS * 1000);
  return {
    token: issueQrCode(rollCallQrSecret, sessionId, scannedAt).token,
    number: issueQrCode(rollCallQrSecret, sessionId, new Date(now)).number,
  };
}
