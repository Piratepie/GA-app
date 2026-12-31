import type {
  AddVotersPayload,
  BallotInput,
  CreateVotingSessionPayload,
  GuestCodeDto,
  GuestVotingSessionDto,
  HolderCandidateDto,
  ImmediateResultsPayload,
  PendingVotesDto,
  PlanVotingInput,
  QuorumDto,
  RegisteredVotersDto,
  RollCallCheckInDto,
  RollCallCheckInInput,
  RollCallQrTokenDto,
  StartVotingSessionInput,
  SubmitVoteInput,
  TicketHistoryDto,
  UpdateVotingSessionInput,
  VoteReceiptDto,
  VoterRollDto,
  VotingResultsDto,
  VotingRolesDto,
  VotingSessionDto,
  VotingSessionSummaryDto,
  VotingTicketDto,
} from '@ga-app/shared';
import { apiDelete, apiFetch, apiGet, apiPost, apiPut, apiUploadFile, withQuery } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';
import type { SessionAction, SessionFilter } from './domain/session';

const SESSIONS = '/voting-sessions';
const one = (id: string) => `${SESSIONS}/${id}`;

/** The address of the stream that tells who votes or checks in. */
export const sessionEventsUrl = (id: string) => apiUrl(`/sse${one(id)}`);

export const sessionsGateway = {
  list: ({ archived, eventId }: SessionFilter) =>
    apiGet<{ sessions: VotingSessionSummaryDto[] }>(
      withQuery(SESSIONS, { archived: archived ? 'true' : null, eventId }),
    ),
  pending: () => apiGet<PendingVotesDto>(`${SESSIONS}/my-pending`),
  get: (id: string) => apiGet<VotingSessionDto>(one(id)),
  create: (input: CreateVotingSessionPayload) => apiPost<VotingSessionDto>(SESSIONS, input),
  update: (id: string, input: UpdateVotingSessionInput) => apiPut<VotingSessionDto>(one(id), input),
  run: (id: string, action: SessionAction) =>
    apiPost<VotingSessionDto & { ended?: boolean }>(`${one(id)}/${action}`),
  delete: (id: string) => apiDelete(one(id)),
  start: (id: string, input: StartVotingSessionInput) =>
    apiPost<VotingSessionDto>(`${one(id)}/start`, input),
  plan: (id: string, input: PlanVotingInput) => apiPut<VotingSessionDto>(`${one(id)}/plan`, input),
  cancelPlan: (id: string) => apiDelete<VotingSessionDto>(`${one(id)}/plan`),
  extend: (id: string, endsAt: string) =>
    apiPost<VotingSessionDto>(`${one(id)}/extend`, { endsAt }),
  replaceBallots: (id: string, ballots: BallotInput[]) =>
    apiPut<VotingSessionDto>(`${one(id)}/ballots`, { ballots }),
  results: (id: string) => apiGet<VotingResultsDto>(`${one(id)}/results`),
  saveCount: (id: string, input: ImmediateResultsPayload) =>
    apiPost<VotingResultsDto>(`${one(id)}/immediate-results`, input),
  submit: (id: string, input: SubmitVoteInput) => apiPost<VoteReceiptDto>(`${one(id)}/vote`, input),
  quorum: (id: string) => apiGet<{ quorum: QuorumDto | null }>(`${one(id)}/quorum`),
  /** Roles that can be given to somebody for one vote. */
  roles: () => apiGet<VotingRolesDto>('/permission-roles/voting'),
};

/** The seats, and who holds them. */
export const votersGateway = {
  add: (id: string, voters: AddVotersPayload['voters']) =>
    apiPost<VoterRollDto>(`${one(id)}/voters`, { voters }),
  import: (id: string, file: File) => apiUploadFile<VoterRollDto>(`${one(id)}/voters/import`, file),
  copy: (id: string, sourceSessionId: string) =>
    apiPost<VoterRollDto>(`${one(id)}/voters/import-from-session`, { sourceSessionId }),
  fillFromWeights: (id: string) => apiPost<VoterRollDto>(`${one(id)}/voters/from-weights`),
  remove: (id: string, ticketId: string) =>
    apiDelete<VoterRollDto>(`${one(id)}/voters/${ticketId}`),
  /** What the confirmed registrations of delegates and proxies would change on the voter list. */
  registered: (id: string) => apiGet<RegisteredVotersDto>(`${one(id)}/registered-voters`),
  assignRegistered: (id: string) => apiPost<RegisteredVotersDto>(`${one(id)}/registered-voters`),
  candidates: (id: string, text: string) =>
    apiGet<{ users: HolderCandidateDto[] }>(withQuery(`${one(id)}/holder-candidates`, { q: text })),
};

const ticket = (id: string, ticketId: string) => `${one(id)}/tickets/${ticketId}`;

export interface Reassignment {
  ticketId: string;
  newHolderUserId: string;
  reason: string;
}

export const ticketsGateway = {
  history: (id: string, ticketId: string) =>
    apiGet<TicketHistoryDto>(`${ticket(id, ticketId)}/history`),
  reassign: (id: string, { ticketId, ...input }: Reassignment) =>
    apiPost<VotingTicketDto>(`${ticket(id, ticketId)}/reassign`, input),
  createGuestCode: (id: string, ticketId: string, sendEmail: boolean) =>
    apiPost<GuestCodeDto>(`${ticket(id, ticketId)}/guest-code`, { sendEmail }),
  setPresence: (id: string, ticketId: string, present: boolean) =>
    apiPut<VotingTicketDto>(`${ticket(id, ticketId)}/presence`, { present }),
};

export const rollCallGateway = {
  qr: (id: string) => apiGet<RollCallQrTokenDto>(`${one(id)}/roll-call/qr-token`),
  checkIn: (id: string, input: RollCallCheckInInput) =>
    apiPost<RollCallCheckInDto>(`${one(id)}/roll-call/check-in`, input),
  publish: (id: string) =>
    apiPost<VotingResultsDto>(`${one(id)}/roll-call/results`, { publish: true }),
};

const guest = (sessionId: string) => `/vote/guest/${sessionId}`;

export const guestGateway = {
  get: (sessionId: string, code: string) =>
    apiFetch<GuestVotingSessionDto>(guest(sessionId), { headers: { 'X-Guest-Code': code } }),
  submit: (sessionId: string, code: string, input: Omit<SubmitVoteInput, 'ticketId'>) =>
    apiPost<VoteReceiptDto>(guest(sessionId), { code, ...input }),
};
