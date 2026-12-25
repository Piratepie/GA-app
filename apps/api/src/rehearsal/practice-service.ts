import crypto from 'node:crypto';
import type {
  AgendaDto,
  BallotChoice,
  PracticePersonDto,
  PracticePersonKind,
  RequestFloorPayload,
  VotingBallotDto,
  VotingSessionDto,
} from '@ga-app/shared';
import { createSession } from '../core/auth/session-service.js';
import { fullName } from '../core/db/users.js';
import { conflict, notFound } from '../core/errors.js';
import type { AppDeps } from '../types.js';
import { CHAIR_ID, PRACTICE_PEOPLE, proxiesOf } from './people.js';
import {
  asPerson,
  PRACTICE_CLIENT_AGENT,
  type PracticeCall,
  type PracticeRequest,
} from './practice-client.js';

const TAKEN_FOR_MS = 2 * 60 * 60 * 1000;
const AT_THE_SAME_TIME = 5;

const SPEAKING_KINDS: readonly PracticePersonKind[] = ['DELEGATE', 'REPRESENTATIVE'];
const SPEAKERS: readonly RequestFloorPayload[] = [
  {
    kind: 'QUESTION',
    title: 'Costs of the practice event',
    context:
      'The travel costs went up by a quarter. Is that still in the budget, or do we ask for a higher fee?',
  },
  { kind: 'DISCUSSION', title: 'Why the moon is so far away' },
  { type: 'RESPONSE' },
];
const MESSAGES = [
  { type: 'QUESTION', summary: 'What will the practice budget be spent on?', anonymous: false },
  { type: 'QUESTION', summary: 'Why is the moon so far away?', anonymous: true },
  { type: 'APPRECIATION', text: 'Thank you for this well-prepared practice GA!', anonymous: false },
] as const;

/** Signing in as a practice person, and what the persons nobody plays do on request. */
export class PracticeService {
  constructor(
    private readonly deps: AppDeps,
    private readonly request: PracticeRequest,
  ) {}

  async listPeople(): Promise<PracticePersonDto[]> {
    const taken = await this.takenIds();
    return PRACTICE_PEOPLE.map((person) => ({
      id: person.id,
      name: fullName(person),
      country: person.country,
      kind: person.kind,
      proxyFor: proxiesOf(person.id),
      isTaken: taken.has(person.id),
    }));
  }

  /** Returns the token of the new sign-in. The previous person of this browser becomes free. */
  async enter(personId: string, previousSessionId: string | null): Promise<string> {
    if (!PRACTICE_PEOPLE.some((person) => person.id === personId)) {
      throw notFound(
        'PRACTICE_PERSON_NOT_FOUND',
        'This person does not take part in the rehearsal',
      );
    }
    if (previousSessionId) {
      await this.deps.prisma.session.deleteMany({ where: { id: previousSessionId } });
    }
    const { rawToken } = await createSession(this.deps.prisma, personId, {}, 1);
    return rawToken;
  }

  /** Everybody votes who has not yet, except for guests and people that somebody plays. */
  async vote(sessionId: string): Promise<number> {
    const session = await this.asChair((call) =>
      call<VotingSessionDto>('GET', `/voting-sessions/${sessionId}`),
    );
    if (session.status !== 'OPEN') {
      throw session.status === 'ENDED' || session.status === 'PUBLISHED'
        ? conflict('VOTING_CLOSED', 'Voting has ended')
        : conflict('VOTING_NOT_STARTED', 'Voting has not started yet');
    }
    const taken = await this.takenIds();
    const seats = session.tickets.filter((seat) => seat.votedAt === null && !seat.isGuest);
    let count = 0;
    for (const [holder, own] of Map.groupBy(seats, (seat) => seat.holderUserId)) {
      if (!holder || taken.has(holder)) continue;
      await this.as(holder, async (call) => {
        for (const seat of own) {
          await call('POST', `/voting-sessions/${sessionId}/vote`, {
            ticketId: seat.id,
            idempotencyKey: crypto.randomUUID(),
            choices: session.ballots.map(randomChoice),
          });
          count += 1;
        }
      });
    }
    return count;
  }

  /** Marks everybody present, except for people that somebody plays: they check in themselves. */
  async checkIn(sessionId: string): Promise<number> {
    const taken = await this.takenIds();
    return this.asChair(async (call) => {
      const session = await call<VotingSessionDto>('GET', `/voting-sessions/${sessionId}`);
      const absent = session.tickets.filter(
        (seat) => seat.presentAt === null && !taken.has(seat.holderUserId ?? ''),
      );
      for (let i = 0; i < absent.length; i += AT_THE_SAME_TIME) {
        await Promise.all(
          absent.slice(i, i + AT_THE_SAME_TIME).map((seat) =>
            call('PUT', `/voting-sessions/${sessionId}/tickets/${seat.id}/presence`, {
              present: true,
            }),
          ),
        );
      }
      return absent.length;
    });
  }

  async askToSpeak(eventId: string): Promise<number> {
    const agenda = await this.asChair((call) =>
      call<AgendaDto>('GET', `/agenda?eventId=${encodeURIComponent(eventId)}`),
    );
    const waiting = new Set(agenda.waiting.map((speaker) => speaker.user?.id));
    const speakers = (await this.freeDelegates())
      .filter((id) => !waiting.has(id))
      .slice(0, SPEAKERS.length);
    for (const [index, id] of speakers.entries()) {
      await this.as(id, (call) => call('POST', `/agenda/${eventId}/speakers`, SPEAKERS[index]));
    }
    return speakers.length;
  }

  async writeMessages(topicId: string): Promise<number> {
    const authors = (await this.freeDelegates()).slice(0, MESSAGES.length);
    for (const [index, id] of authors.entries()) {
      await this.as(id, (call) => call('POST', `/topics/${topicId}/messages`, MESSAGES[index]));
    }
    return authors.length;
  }

  private as<T>(personId: string, fn: (call: PracticeCall) => Promise<T>): Promise<T> {
    return asPerson(this.deps, this.request, personId, fn);
  }

  private asChair<T>(fn: (call: PracticeCall) => Promise<T>): Promise<T> {
    return this.as(CHAIR_ID, fn);
  }

  /** In a random order, so that it is not always the same countries that speak. */
  private async freeDelegates(): Promise<string[]> {
    const taken = await this.takenIds();
    return PRACTICE_PEOPLE.filter(
      (person) => SPEAKING_KINDS.includes(person.kind) && !taken.has(person.id),
    )
      .map((person) => ({ id: person.id, order: Math.random() }))
      .sort((a, b) => a.order - b.order)
      .map(({ id }) => id);
  }

  private async takenIds(): Promise<Set<string>> {
    const sessions = await this.deps.prisma.session.findMany({
      where: {
        lastSeenAt: { gt: new Date(Date.now() - TAKEN_FOR_MS) },
        OR: [{ userAgent: null }, { userAgent: { not: PRACTICE_CLIENT_AGENT } }],
      },
      select: { userId: true },
    });
    return new Set(sessions.map((session) => session.userId));
  }
}

/** Mostly the first option, so that a rehearsal usually has a clear result, and some abstentions. */
function randomChoice(ballot: VotingBallotDto): BallotChoice {
  const chance = Math.random();
  const others = ballot.options.slice(1);
  const option =
    chance < 0.1
      ? undefined
      : chance < 0.75
        ? ballot.options[0]
        : others[Math.floor(Math.random() * others.length)];
  return { ballotId: ballot.id, optionId: option?.id ?? null };
}
