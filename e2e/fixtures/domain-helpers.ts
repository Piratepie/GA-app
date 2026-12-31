import type { ApiClient } from './api-client.js';
import { uniqueRunId } from './isolation.js';
import { PERSONAS } from './personas.js';

export interface CategoryDto {
  id: string;
  name: string;
  color: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GaEventDto {
  id: string;
  name: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VotingOptionDto {
  id: string;
  label: string;
  sortOrder?: number;
}

export interface VotingBallotDto {
  id: string;
  text: string;
  majority: { id: string; name: string };
  sortOrder?: number;
  options: VotingOptionDto[];
}

export interface VotingTicketDto {
  id: string;
  voterIdentifier: string;
  label: string;
  weight: number;
  holderUserId: string | null;
  holderEmail: string | null;
  isGuest: boolean;
  signedInAt: string | null;
  votedAt: string | null;
  presentAt?: string | null;
}

export interface VotingSessionDto {
  id: string;
  name: string;
  description?: string;
  type: 'FORM_PUBLIC' | 'FORM_SECRET' | 'IMMEDIATE' | 'ROLL_CALL';
  isWeighted: boolean;
  eventId: string | null;
  publishedSince: string | null;
  startsAt: string | null;
  endsAt: string | null;
  timezone?: string;
  resultsPublished: boolean;
  publishedAt: string | null;
  archivedAt: string | null;
  ballots?: VotingBallotDto[];
  tickets?: VotingTicketDto[];
}

export interface TopicDto {
  id: string;
  type: 'STANDARD' | 'LIVE';
  name: string;
  content: string;
  categoryId: string;
  eventId: string;
  publishedSince: string | null;
  willCloseAt: string | null;
  closedAt: string | null;
  archivedAt: string | null;
  acceptAnswersUntil?: string | null;
  mustBeSigned?: boolean;
  appreciations?: boolean;
  shouldBeLiveAt?: string | null;
  numOfQuestions?: number;
}

export interface OpportunityDto {
  id: string;
  name: string;
  content: string;
  contactEmail?: string;
  publishedSince: string | null;
  willCloseAt: string | null;
  closedAt: string | null;
  archivedAt: string | null;
  yearOfCreation?: number;
  numOfApplications?: number;
}

export async function createCategory(
  adminClient: ApiClient,
  name = `Cat ${uniqueRunId('cat')}`,
  color = 'ESNcyan',
): Promise<CategoryDto> {
  const res = await adminClient.post<CategoryDto>('/api/v1/categories', { name, color });
  if (res.status !== 201) {
    throw new Error(`POST /api/v1/categories failed (${res.status}): ${res.rawText}`);
  }
  return res.body;
}

export async function createEvent(
  adminClient: ApiClient,
  name = `Event ${uniqueRunId('evt')}`,
): Promise<GaEventDto> {
  const res = await adminClient.post<GaEventDto>('/api/v1/events', { name });
  if (res.status !== 201) {
    throw new Error(`POST /api/v1/events failed (${res.status}): ${res.rawText}`);
  }
  return res.body;
}

/** Cleans up. The app refuses to delete a vote that is still open, so this stops it first. */
export async function deleteVotingSession(adminClient: ApiClient, id: string): Promise<void> {
  await adminClient.post(`/api/v1/voting-sessions/${id}/stop`);
  await adminClient.delete(`/api/v1/voting-sessions/${id}`);
}

/** Scans the QR code and waits, as in the room, until the next number is on the screen. */
export async function readCheckInCode(
  chairClient: ApiClient,
  sessionId: string,
): Promise<{ token: string; number: string }> {
  const read = async () => {
    const res = await chairClient.get<{
      token: string;
      number: string;
      expiresAt: string;
      now: string;
    }>(`/api/v1/voting-sessions/${sessionId}/roll-call/qr-token`);
    if (res.status !== 200) throw new Error(`No QR code (${res.status}): ${res.rawText}`);
    return res.body;
  };
  const scanned = await read();
  const msLeft = Date.parse(scanned.expiresAt) - Date.parse(scanned.now);
  await new Promise((resolve) => setTimeout(resolve, msLeft + 100));
  return { token: scanned.token, number: (await read()).number };
}

/** A roll call and a show of hands stay open until somebody publishes them. */
export async function openInRoom(adminClient: ApiClient, id: string): Promise<void> {
  const res = await adminClient.post(`/api/v1/voting-sessions/${id}/start`, {});
  if (res.status !== 200) throw new Error(`Could not open ${id} (${res.status}): ${res.rawText}`);
}

export async function createVotingSession(
  adminClient: ApiClient,
  payload: Record<string, unknown>,
): Promise<VotingSessionDto> {
  const res = await adminClient.post<VotingSessionDto>('/api/v1/voting-sessions', payload);
  if (res.status !== 201) {
    throw new Error(`POST /api/v1/voting-sessions failed (${res.status}): ${res.rawText}`);
  }
  return res.body;
}

/** A live topic starts closed and has somebody who answers, unless `payload` says otherwise. */
export async function createTopic(
  adminClient: ApiClient,
  payload: Record<string, unknown>,
): Promise<TopicDto> {
  const live = {
    opensByHand: true,
    subjects: [{ type: 'USER', userId: PERSONAS.scrutineer.id }],
  };
  const res = await adminClient.post<TopicDto>('/api/v1/topics', {
    ...(payload.type === 'LIVE' && live),
    ...payload,
  });
  if (res.status !== 201) {
    throw new Error(`POST /api/v1/topics failed (${res.status}): ${res.rawText}`);
  }
  return res.body;
}

export async function createOpportunity(
  client: ApiClient,
  payload: Record<string, unknown>,
): Promise<OpportunityDto> {
  const res = await client.post<OpportunityDto>('/api/v1/opportunities', payload);
  if (res.status !== 201) {
    throw new Error(`POST /api/v1/opportunities failed (${res.status}): ${res.rawText}`);
  }
  return res.body;
}

export function futureIso(minutesFromNow: number): string {
  return new Date(Date.now() + minutesFromNow * 60_000).toISOString();
}

export function pastIso(secondsAgo: number): string {
  return new Date(Date.now() - secondsAgo * 1_000).toISOString();
}

export const BUILT_IN_BADGE_SPECS: ReadonlyArray<{
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly autoTrigger: string | null;
}> = [
  {
    id: 'RISING_STAR',
    name: 'Rising Star',
    description: "You're the bright future of our Network. Congrats, candidate!",
    autoTrigger: 'RISING_STAR',
  },
  {
    id: 'FIRST_QUESTION',
    name: 'First question',
    description: 'Congrats for starting your way into the app!',
    autoTrigger: 'FIRST_QUESTION',
  },
  {
    id: 'QUESTIONS_MASTER',
    name: 'Question Master',
    description:
      'This is the way! Asking lots of healthy questions help the Network grow stronger.',
    autoTrigger: 'QUESTIONS_MASTER',
  },
  {
    id: 'FIRST_DANCE',
    name: 'First dance',
    description:
      'You are paving the way for others and have no shame in being the first to intervene. We like you!',
    autoTrigger: 'FIRST_DANCE',
  },
  {
    id: 'NEWCOMER',
    name: 'Newcomer',
    description: "You're finally acclimating to the tool. We are happy about it!",
    autoTrigger: 'NEWCOMER',
  },
  {
    id: 'LOVE_GIVER',
    name: 'The Love Giver',
    description: "You're a true supporter! Continue smashing that upvote button!",
    autoTrigger: 'LOVE_GIVER',
  },
  {
    id: 'CHEERGIVER',
    name: 'Cheergiver',
    description: 'The appreciation round is your arena! As loud as you can be.',
    autoTrigger: 'CHEERGIVER',
  },
  {
    id: 'PRESENT',
    name: 'Present!',
    description: 'You were there when it counted. An assembly is nothing without its people.',
    autoTrigger: 'PRESENT',
  },
  {
    id: 'CROWD_FAVOURITE',
    name: 'Crowd favourite',
    description: 'You asked what everybody was wondering about. The room is behind you!',
    autoTrigger: 'CROWD_FAVOURITE',
  },
  {
    id: 'STANDING_OVATION',
    name: 'Standing ovation',
    description: 'What an answer! We can still hear the applause.',
    autoTrigger: 'STANDING_OVATION',
  },
  {
    id: 'LAWMAKER',
    name: 'Lawmaker',
    description: 'You put it in writing. Your idea is now up to the assembly.',
    autoTrigger: 'LAWMAKER',
  },
  {
    id: 'CHANGE_MAKER',
    name: 'Change maker',
    description: 'The assembly said yes! ESN is a little different because of you.',
    autoTrigger: 'CHANGE_MAKER',
  },
  {
    id: 'CHAIRING_TEAM',
    name: 'Plenary Captain',
    description:
      'You keep the whole assembly on course, from the first roll call to the last vote.',
    autoTrigger: 'CHAIRING_TEAM',
  },
  {
    id: 'GA_CHAIR',
    name: 'Keeper of the Gavel',
    description:
      'When you speak, the plenary listens. When you do not, somebody has the floor thanks to you.',
    autoTrigger: 'GA_CHAIR',
  },
  {
    id: 'GA_ADMINISTRATOR',
    name: 'Walking Rulebook',
    description: 'You know which article it is before anybody has finished the question.',
    autoTrigger: 'GA_ADMINISTRATOR',
  },
  {
    id: 'GA_SECRETARY',
    name: 'Memory of the GA',
    description: 'If it is not in your minutes, it did not happen.',
    autoTrigger: 'GA_SECRETARY',
  },
  {
    id: 'INTERNATIONAL_BOARD',
    name: 'All on Board',
    description: 'You carry the Network, and answer for it in front of the whole assembly.',
    autoTrigger: 'INTERNATIONAL_BOARD',
  },
  {
    id: 'AUDIT_COMMISSION',
    name: 'Eagle Eye',
    description: 'No receipt, report or procedure escapes you. The Network is better for it.',
    autoTrigger: 'AUDIT_COMMISSION',
  },
  {
    id: 'ARBITRATION_BOARD',
    name: 'Voice of Reason',
    description: 'You listen to both sides and find the way forward when nobody else can.',
    autoTrigger: 'ARBITRATION_BOARD',
  },
  {
    id: 'ORGANISING_COMMITTEE',
    name: 'Home of the GA',
    description:
      'Beds, meals, microphones and very little sleep. Without you there is no assembly.',
    autoTrigger: 'ORGANISING_COMMITTEE',
  },
  {
    id: 'SCRUTINEER',
    name: 'Every Vote Counts',
    description: 'You check the count, so that everybody can trust the result.',
    autoTrigger: 'SCRUTINEER',
  },
  {
    id: 'MASTER_COUNTER',
    name: 'Human Calculator',
    description: 'Vote after vote, and the numbers still add up. Impressive!',
    autoTrigger: 'MASTER_COUNTER',
  },
  {
    id: 'CHAIRING_WIZARD',
    name: 'Chairing Wizard',
    description:
      'You know how it feels to be on the other side of the desk. Be sure to stand up from time to time!',
    autoTrigger: null,
  },
  {
    id: 'ENERGY_DRIVER',
    name: 'Energy Driver',
    description: 'You are like a magnet: people float around your endless energy: on fire!',
    autoTrigger: null,
  },
  {
    id: 'FABULOUS_SCRIBE',
    name: 'Fabulous Scribe',
    description: 'Your pen work is helping the Network be better. You should be proud!',
    autoTrigger: null,
  },
  {
    id: 'JOKER',
    name: 'Joker',
    description: 'The sovereign of the spam chats. The memes master. The jokes authority.',
    autoTrigger: null,
  },
  {
    id: 'KNOW_IT_ALL',
    name: 'Know-It-All Streak',
    description: 'Soooo many questions, but you saw it through. Amazing job!',
    autoTrigger: 'KNOW_IT_ALL',
  },
  {
    id: 'ONLOOKER',
    name: 'Onlooker',
    description: 'Nothing escapes your sight! Thanks for sharing your superpower with us.',
    autoTrigger: null,
  },
  {
    id: 'PLENARIES_RUNNER',
    name: 'Plenaries Runner',
    description: 'Such legwork: how many calories did you burn? Thank you!',
    autoTrigger: null,
  },
  {
    id: 'POKEMON_HUNTER',
    name: 'Pokemon Hunter',
    description: "You did catch'em all! Every candidates knows you now.",
    autoTrigger: null,
  },
  {
    id: 'RAPID_ROCKET_SPEAKER',
    name: 'Rapid rocket speaker',
    description: 'Faster than the speed of sound. Eminem is that you?',
    autoTrigger: null,
  },
  {
    id: 'SHOW_MAKER',
    name: 'Show maker',
    description: "If there's some fuss, you're around. Drama is your bread and butter.",
    autoTrigger: null,
  },
  {
    id: 'SPECTATOR',
    name: 'Spectator',
    description:
      "Maybe you're not in the centre of the action, but damn, such a spectator. Enjoy, my friend!",
    autoTrigger: null,
  },
];

export const ALL_EMAIL_TEMPLATE_KEYS = [
  'notify-new-question',
  'notify-new-answer',
  'notify-application-approved',
  'notify-application-rejected',
  'notify-voting-open',
  'notify-new-communication',
  'notify-upcoming-deadline',
  'notify-guest-voting-code',
] as const;

export const ALL_CATEGORY_COLORS = [
  'ESNcyan',
  'ESNdarkBlue',
  'ESNorange',
  'ESNpink',
  'ESNgreen',
  'medium',
  'light',
  'dark',
  'white',
] as const;

export const ALL_USER_ROLES = [
  'INTERNATIONAL_BOARD',
  'INTERNATIONAL_SECRETARIAT',
  'INTERNATIONAL_GA_CT',
  'INTERNATIONAL_AB',
  'INTERNATIONAL_AC',
  'INTERNATIONAL_LEVEL',
  'NATIONAL_BOARD',
  'NATIONAL_LEVEL',
  'LOCAL_BOARD',
  'LOCAL_LEVEL',
] as const;
