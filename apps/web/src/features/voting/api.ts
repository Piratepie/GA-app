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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiFetch, apiGet, apiPost, apiPut } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';
import { useEventSource, useEventSourceConnected } from '@/lib/useEventSource';

const POLL_INTERVAL_MS = 15_000;

export const votingKeys = {
  all: ['voting'] as const,
  session: (id: string) => ['voting', 'session', id] as const,
  roll: (id: string) => ['voting', 'session', id, 'roll'] as const,
  results: (id: string) => ['voting', 'session', id, 'results'] as const,
};

const base = (id: string) => `/voting-sessions/${id}`;

type VotingListDto = { sessions: VotingSessionSummaryDto[] };

export function useVotingSessions(
  filter: { archived: boolean; eventId: string },
  options: {
    enabled?: boolean;
    /** Ask again every few seconds while this is true, for when the live connection is blocked. */
    pollWhile?: (sessions: VotingListDto['sessions']) => boolean;
  } = {},
) {
  const params = new URLSearchParams();
  if (filter.archived) params.set('archived', 'true');
  if (filter.eventId) params.set('eventId', filter.eventId);
  const sseConnected = useEventSourceConnected(apiUrl('/sse/user'));
  return useQuery({
    queryKey: ['voting', 'list', filter],
    queryFn: () => apiGet<VotingListDto>(`/voting-sessions?${params}`),
    enabled: options.enabled,
    refetchInterval: (query) => {
      if (sseConnected) return false;
      return options.pollWhile?.(query.state.data?.sessions ?? []) ? POLL_INTERVAL_MS : false;
    },
  });
}

export function usePendingVotes(enabled = true) {
  return useQuery({
    queryKey: ['voting', 'pending'],
    queryFn: () => apiGet<PendingVotesDto>('/voting-sessions/my-pending'),
    enabled,
  });
}

function untilBoundary(iso: string | null | undefined): number | false {
  if (!iso) return false;
  const remaining = Date.parse(iso) - Date.now();
  if (!Number.isFinite(remaining)) return false;
  return Math.max(remaining + 500, 1_000);
}

export function useVotingSession(id: string) {
  const userSseConnected = useEventSourceConnected(apiUrl('/sse/user'));
  const sessionSseConnected = useEventSourceConnected(apiUrl(`/sse/voting-sessions/${id}`));
  const sseConnected = userSseConnected || sessionSseConnected;
  return useQuery({
    queryKey: votingKeys.session(id),
    queryFn: () => apiGet<VotingSessionDto>(base(id)),
    // Server-Sent Events deliver changes at once; polling only covers a blocked stream or clock expiry.
    refetchInterval: (query) => {
      const session = query.state.data;
      if (!session) return false;
      if (session.status !== 'OPEN' && session.status !== 'READY') return false;
      if (!sseConnected) return POLL_INTERVAL_MS;
      if (session.status === 'OPEN') return untilBoundary(session.endsAt);
      return untilBoundary(session.plannedOpening?.startsAt);
    },
  });
}

export function useVotingResults(id: string, enabled: boolean) {
  return useQuery({
    queryKey: votingKeys.results(id),
    queryFn: () => apiGet<VotingResultsDto>(`${base(id)}/results`),
    enabled,
  });
}

export function useVoterRoll(id: string) {
  return useQuery({
    queryKey: votingKeys.roll(id),
    queryFn: () => apiGet<VoterRollDto>(`${base(id)}/voters`),
  });
}

export function useTicketHistory(id: string, ticketId: string) {
  return useQuery({
    queryKey: ['voting', 'session', id, 'history', ticketId],
    queryFn: () => apiGet<TicketHistoryDto>(`${base(id)}/tickets/${ticketId}/history`),
  });
}

export function useHolderCandidates(id: string, query: string) {
  return useQuery({
    queryKey: ['voting', 'session', id, 'candidates', query],
    queryFn: () =>
      apiGet<{ users: HolderCandidateDto[] }>(
        `${base(id)}/holder-candidates?q=${encodeURIComponent(query)}`,
      ),
    enabled: query.trim().length >= 2,
    placeholderData: (previous) => previous,
  });
}

/** All voting mutations change what other voting screens show, so they share one refresh. */
function useVotingMutation<TInput, TOutput>(mutationFn: (input: TInput) => Promise<TOutput>) {
  const queryClient = useQueryClient();
  return useMutation<TOutput, Error, TInput>({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: votingKeys.all }),
  });
}

export function useCreateSession() {
  return useVotingMutation((input: CreateVotingSessionPayload) =>
    apiPost<VotingSessionDto>('/voting-sessions', input),
  );
}

export function useUpdateSession(id: string) {
  return useVotingMutation((input: UpdateVotingSessionInput) =>
    apiPut<VotingSessionDto>(base(id), input),
  );
}

export type SessionAction =
  'archive' | 'unarchive' | 'duplicate' | 'stop' | 'check-early-end' | 'publish-results';

export function useSessionAction(id: string) {
  return useVotingMutation((action: SessionAction) =>
    apiPost<VotingSessionDto & { ended?: boolean }>(`${base(id)}/${action}`),
  );
}

export function useDeleteSession(id: string) {
  return useVotingMutation(() => apiDelete(base(id)));
}

export function useStartSession(id: string) {
  return useVotingMutation((input: StartVotingSessionInput) =>
    apiPost<VotingSessionDto>(`${base(id)}/start`, input),
  );
}

export function usePlanVoting(id: string) {
  return useVotingMutation((input: PlanVotingInput) =>
    apiPut<VotingSessionDto>(`${base(id)}/plan`, input),
  );
}

export function useCancelPlan(id: string) {
  return useVotingMutation(() => apiDelete<VotingSessionDto>(`${base(id)}/plan`));
}

export function useExtendSession(id: string) {
  return useVotingMutation((endsAt: string) =>
    apiPost<VotingSessionDto>(`${base(id)}/extend`, { endsAt }),
  );
}

export function useReplaceBallots(id: string) {
  return useVotingMutation((ballots: BallotInput[]) =>
    apiPut<VotingSessionDto>(`${base(id)}/ballots`, { ballots }),
  );
}

export function useAddVoters(id: string) {
  return useVotingMutation((voters: AddVotersPayload['voters']) =>
    apiPost<VoterRollDto>(`${base(id)}/voters`, { voters }),
  );
}

export function useImportVoters(id: string) {
  return useVotingMutation((file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiFetch<VoterRollDto>(`${base(id)}/voters/import`, { method: 'POST', body: form });
  });
}

export function useCopyVoters(id: string) {
  return useVotingMutation((sourceSessionId: string) =>
    apiPost<VoterRollDto>(`${base(id)}/voters/import-from-session`, { sourceSessionId }),
  );
}

export function useFillFromWeights(id: string) {
  return useVotingMutation(() => apiPost<VoterRollDto>(`${base(id)}/voters/from-weights`));
}

export function useRemoveVoter(id: string) {
  return useVotingMutation((ticketId: string) =>
    apiDelete<VoterRollDto>(`${base(id)}/voters/${ticketId}`),
  );
}

export function useReassignTicket(id: string) {
  return useVotingMutation(
    ({ ticketId, ...input }: { ticketId: string; newHolderUserId: string; reason: string }) =>
      apiPost<VotingTicketDto>(`${base(id)}/tickets/${ticketId}/reassign`, input),
  );
}

export function useCreateGuestCode(id: string) {
  return useVotingMutation(({ ticketId, sendEmail }: { ticketId: string; sendEmail: boolean }) =>
    apiPost<GuestCodeDto>(`${base(id)}/tickets/${ticketId}/guest-code`, { sendEmail }),
  );
}

export function useSubmitVote(id: string) {
  return useVotingMutation((input: SubmitVoteInput) =>
    apiPost<VoteReceiptDto>(`${base(id)}/vote`, input),
  );
}

export function useSaveImmediateResults(id: string) {
  return useVotingMutation((input: ImmediateResultsPayload) =>
    apiPost<VotingResultsDto>(`${base(id)}/immediate-results`, input),
  );
}

/** What the confirmed registrations of delegates and proxies would change on the voter list. */
export function useRegisteredVoters(id: string) {
  return useQuery({
    queryKey: ['voting', 'session', id, 'registered'],
    queryFn: () => apiGet<RegisteredVotersDto>(`${base(id)}/registered-voters`),
  });
}

export function useAssignRegisteredVoters(id: string) {
  return useVotingMutation(() => apiPost<RegisteredVotersDto>(`${base(id)}/registered-voters`));
}

export function useRollCallQr(id: string) {
  return useQuery({
    queryKey: ['voting', 'session', id, 'qr'],
    queryFn: () => apiGet<RollCallQrTokenDto>(`${base(id)}/roll-call/qr-token`),
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (query) => {
      const expiresAt = query.state.data?.expiresAt;
      if (!expiresAt) return 5_000;
      // The previous code stays valid for one more window, so a second of delay is harmless.
      return Math.min(Math.max(Date.parse(expiresAt) - Date.now() + 250, 1_000), 30_000);
    },
    refetchIntervalInBackground: true,
  });
}

export function useCheckIn(id: string) {
  return useVotingMutation((token: string) =>
    apiPost<RollCallCheckInDto>(`${base(id)}/roll-call/check-in`, { token }),
  );
}

export function useSetPresence(id: string) {
  return useVotingMutation(({ ticketId, present }: { ticketId: string; present: boolean }) =>
    apiPut<VotingTicketDto>(`${base(id)}/tickets/${ticketId}/presence`, { present }),
  );
}

export function usePublishRollCall(id: string) {
  return useVotingMutation(() =>
    apiPost<VotingResultsDto>(`${base(id)}/roll-call/results`, { publish: true }),
  );
}

// --- Guests ------------------------------------------------------------------------------------

const guestPath = (sessionId: string) => `/vote/guest/${sessionId}`;

export function useGuestSession(sessionId: string, code: string) {
  return useQuery({
    queryKey: ['guest-vote', sessionId, code],
    queryFn: () =>
      apiFetch<GuestVotingSessionDto>(guestPath(sessionId), {
        headers: { 'X-Guest-Code': code },
      }),
    enabled: code !== '',
    refetchInterval: (query) =>
      query.state.data && !query.state.data.votedAt && query.state.data.status !== 'ENDED'
        ? POLL_INTERVAL_MS
        : false,
  });
}

export function useSubmitGuestVote(sessionId: string, code: string) {
  const queryClient = useQueryClient();
  return useMutation<VoteReceiptDto, Error, Omit<SubmitVoteInput, 'ticketId'>>({
    mutationFn: (input) => apiPost<VoteReceiptDto>(guestPath(sessionId), { code, ...input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['guest-vote', sessionId] }),
  });
}

// --- Live updates for managers -----------------------------------------------------------------

type TicketPatch = Pick<VotingTicketDto, 'status' | 'signedInAt' | 'votedAt' | 'presentAt'>;

function isTicketEvent(data: unknown): data is TicketPatch & { ticketId: string } {
  return typeof data === 'object' && data !== null && 'ticketId' in data;
}

/** Keeps the manage screens current while members vote or check in. */
export function useSessionUpdates(id: string, enabled: boolean): void {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: votingKeys.session(id) });

  const patchTicket = (data: unknown) => {
    if (!isTicketEvent(data)) return;
    const { ticketId, status, signedInAt, votedAt, presentAt } = data;
    const patch = (ticket: VotingTicketDto) =>
      ticket.id === ticketId ? { ...ticket, status, signedInAt, votedAt, presentAt } : ticket;
    queryClient.setQueryData<VotingSessionDto>(
      votingKeys.session(id),
      (old) => old && { ...old, tickets: old.tickets.map(patch) },
    );
    queryClient.setQueryData<VoterRollDto>(
      votingKeys.roll(id),
      (old) => old && { ...old, tickets: old.tickets.map(patch) },
    );
  };

  useEventSource(
    enabled ? apiUrl(`/sse/voting-sessions/${id}`) : null,
    { 'ticket.updated': patchTicket, 'session.updated': refresh },
    refresh,
  );
}

/** Who is present now. Asks again every few seconds, because the roll call is another session. */
export function useQuorum(id: string) {
  return useQuery({
    queryKey: [...votingKeys.session(id), 'quorum'],
    queryFn: () => apiGet<{ quorum: QuorumDto | null }>(`${base(id)}/quorum`),
    refetchInterval: POLL_INTERVAL_MS,
  });
}

/** Roles that can be given to somebody for one vote. */
export function useVotingRoles(): VotingRolesDto['roles'] {
  const query = useQuery({
    queryKey: ['permission-roles', 'voting'],
    queryFn: () => apiGet<VotingRolesDto>('/permission-roles/voting'),
  });
  return query.data?.roles ?? [];
}
