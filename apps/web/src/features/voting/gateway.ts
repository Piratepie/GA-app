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
  SeatListDto,
  StartVotingSessionInput,
  SubmitVoteInput,
  TicketHistoryDto,
  UpdateVotingSessionInput,
  VoteReceiptDto,
  VotingResultsDto,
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
};

const list = (id: string) => `/seat-lists/${id}`;

export interface Reassignment {
  ticketId: string;
  newHolderUserId: string;
  reason: string;
}

/** Who may vote. `id` is the event, or a vote without one. */
export const seatListsGateway = {
  get: (id: string) => apiGet<SeatListDto>(list(id)),
  add: (id: string, voters: AddVotersPayload['voters']) =>
    apiPost<SeatListDto>(`${list(id)}/seats`, { voters }),
  import: (id: string, file: File) => apiUploadFile<SeatListDto>(`${list(id)}/import`, file),
  copy: (id: string, fromListId: string) =>
    apiPost<SeatListDto>(`${list(id)}/copy`, { fromListId }),
  fillFromOrganisations: (id: string) => apiPost<SeatListDto>(`${list(id)}/from-organisations`),
  remove: (id: string, seatId: string) => apiDelete<SeatListDto>(`${list(id)}/seats/${seatId}`),
  /** What the confirmed registrations of delegates and proxies would change. */
  registered: (id: string) => apiGet<RegisteredVotersDto>(`${list(id)}/registered-voters`),
  assignRegistered: (id: string) => apiPost<RegisteredVotersDto>(`${list(id)}/registered-voters`),
  candidates: (text: string) =>
    apiGet<{ users: HolderCandidateDto[] }>(
      withQuery('/seat-lists/holder-candidates', { q: text }),
    ),
  history: (id: string, seatId: string) =>
    apiGet<TicketHistoryDto>(`${list(id)}/seats/${seatId}/history`),
  reassign: (id: string, { ticketId, ...input }: Reassignment) =>
    apiPut<VotingTicketDto>(`${list(id)}/seats/${ticketId}/holder`, input),
};

const ticket = (id: string, ticketId: string) => `${one(id)}/tickets/${ticketId}`;

export const ticketsGateway = {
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
