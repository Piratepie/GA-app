import {
  type AddVotersPayload,
  type BallotInput,
  type ImmediateResultsPayload,
  type PlanVotingInput,
  type RollCallCheckInInput,
  type StartVotingSessionInput,
  type SubmitVoteInput,
  type UpdateVotingSessionInput,
  type VotingSessionDto,
  VotingSessionStatus,
  type VotingSessionSummaryDto,
  type VotingTicketDto,
} from '@ga-app/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { AFTER_REFUSAL_TOO, useChange } from '@/lib/useChange';
import { useEventSource } from '@/lib/useEventSource';
import { selectCurrentVotes } from './domain/currentVotes';
import { isOver, type SessionAction, type SessionFilter } from './domain/session';
import {
  guestGateway,
  type Reassignment,
  rollCallGateway,
  seatListsGateway,
  sessionEventsUrl,
  sessionsGateway,
  ticketsGateway,
} from './gateway';

const POLL_INTERVAL_MS = 15_000;

const VOTING = ['voting'];
const sessionKey = (id: string) => [...VOTING, 'session', id];

/** Every change shows on other voting screens too, so they all share one refresh. */
function useVotingChange<TInput, TOutput>(change: (input: TInput) => Promise<TOutput>) {
  return useChange([VOTING], change);
}

// --- Votes -------------------------------------------------------------------------------------

export function useVotingSessions(
  filter: SessionFilter,
  options: {
    enabled?: boolean;
    /** Ask again every few seconds while this is true, for when the live connection is blocked. */
    pollWhile?: (sessions: VotingSessionSummaryDto[]) => boolean;
  } = {},
) {
  return useQuery({
    queryKey: [...VOTING, 'list', filter],
    queryFn: () => sessionsGateway.list(filter),
    enabled: options.enabled,
    refetchInterval: (query) =>
      options.pollWhile?.(query.state.data?.sessions ?? []) ? POLL_INTERVAL_MS : false,
  });
}

/** The votes that matter at this moment in the plenary, open ones first. */
export function useCurrentVotes(eventId: string, linkedSessionId: string | null, enabled: boolean) {
  const select = (sessions: VotingSessionSummaryDto[]) =>
    selectCurrentVotes(sessions, eventId, linkedSessionId);
  const { data } = useVotingSessions(
    { archived: false, eventId: '' },
    {
      enabled,
      // The status decides whether a vote gets the frame or a closed row, so it has to be right.
      pollWhile: (sessions) =>
        select(sessions).some(
          ({ status }) =>
            status === VotingSessionStatus.READY || status === VotingSessionStatus.OPEN,
        ),
    },
  );
  return select(data?.sessions ?? []);
}

export function usePendingVotes(enabled = true) {
  return useQuery({
    queryKey: [...VOTING, 'pending'],
    queryFn: sessionsGateway.pending,
    enabled,
  });
}

export function useVotingSession(id: string) {
  return useQuery({
    queryKey: sessionKey(id),
    queryFn: () => sessionsGateway.get(id),
    // Always, also with a working stream: people without a seat get no event when a vote opens or
    // closes, and nobody gets one when the time is up.
    // Before a vote opens too: a roll call of the event decides who can vote.
    refetchInterval: (query) =>
      query.state.data && !isOver(query.state.data) ? POLL_INTERVAL_MS : false,
  });
}

export function useVotingResults(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [...sessionKey(id), 'results'],
    queryFn: () => sessionsGateway.results(id),
    enabled,
  });
}

/** Who is present now. Asks again every few seconds, because the roll call is another session. */
export function useQuorum(id: string) {
  return useQuery({
    queryKey: [...sessionKey(id), 'quorum'],
    queryFn: () => sessionsGateway.quorum(id),
    refetchInterval: POLL_INTERVAL_MS,
  });
}

export const useCreateSession = () => useVotingChange(sessionsGateway.create);

export const useUpdateSession = (id: string) =>
  useVotingChange((input: UpdateVotingSessionInput) => sessionsGateway.update(id, input));

export const useSessionAction = (id: string) =>
  useVotingChange((action: SessionAction) => sessionsGateway.run(id, action));

export const useDeleteSession = (id: string) => useVotingChange(() => sessionsGateway.delete(id));

export const useStartSession = (id: string) =>
  useVotingChange((input: StartVotingSessionInput) => sessionsGateway.start(id, input));

export const usePlanVoting = (id: string) =>
  useVotingChange((input: PlanVotingInput) => sessionsGateway.plan(id, input));

export const useCancelPlan = (id: string) => useVotingChange(() => sessionsGateway.cancelPlan(id));

export const useExtendSession = (id: string) =>
  useVotingChange((endsAt: string) => sessionsGateway.extend(id, endsAt));

export const useReplaceBallots = (id: string) =>
  useVotingChange((ballots: BallotInput[]) => sessionsGateway.replaceBallots(id, ballots));

export const useSubmitVote = (id: string) =>
  useVotingChange((input: SubmitVoteInput) => sessionsGateway.submit(id, input));

export const useSaveImmediateResults = (id: string) =>
  useVotingChange((input: ImmediateResultsPayload) => sessionsGateway.saveCount(id, input));

// --- Who may vote ------------------------------------------------------------------------------

const listKey = (id: string) => [...VOTING, 'seats', id];

export function useSeatList(id: string | null) {
  return useQuery({
    queryKey: listKey(id ?? ''),
    queryFn: () => seatListsGateway.get(id ?? ''),
    enabled: id !== null,
  });
}

export function useSeatHistory(listId: string, seatId: string) {
  return useQuery({
    queryKey: [...listKey(listId), 'history', seatId],
    queryFn: () => seatListsGateway.history(listId, seatId),
  });
}

export function useHolderCandidates(text: string) {
  return useQuery({
    queryKey: [...VOTING, 'candidates', text],
    queryFn: () => seatListsGateway.candidates(text),
    enabled: text.trim().length >= 2,
    placeholderData: keepPreviousData,
  });
}

/** What the confirmed registrations of delegates and proxies would change on the list. */
export function useRegisteredVoters(listId: string) {
  return useQuery({
    queryKey: [...listKey(listId), 'registered'],
    queryFn: () => seatListsGateway.registered(listId),
  });
}

export const useAssignRegisteredVoters = (listId: string) =>
  useVotingChange(() => seatListsGateway.assignRegistered(listId));

export const useAddVoters = (listId: string) =>
  useVotingChange((voters: AddVotersPayload['voters']) => seatListsGateway.add(listId, voters));

export const useImportVoters = (listId: string) =>
  useVotingChange((file: File) => seatListsGateway.import(listId, file));

export const useCopyVoters = (listId: string) =>
  useVotingChange((fromListId: string) => seatListsGateway.copy(listId, fromListId));

export const useFillFromOrganisations = (listId: string) =>
  useVotingChange(() => seatListsGateway.fillFromOrganisations(listId));

export const useRemoveVoter = (listId: string) =>
  useVotingChange((seatId: string) => seatListsGateway.remove(listId, seatId));

export const useReassignSeat = (listId: string) =>
  useVotingChange((input: Reassignment) => seatListsGateway.reassign(listId, input));

export const useCreateGuestCode = (id: string) =>
  useVotingChange(({ ticketId, sendEmail }: { ticketId: string; sendEmail: boolean }) =>
    ticketsGateway.createGuestCode(id, ticketId, sendEmail),
  );

/** Shows the tick at once: during a roll call somebody ticks one seat right after the other. */
export function useSetPresence(id: string) {
  const queryClient = useQueryClient();
  return useChange(
    [VOTING],
    ({ ticketId, present }: { ticketId: string; present: boolean }) => {
      void queryClient.cancelQueries({ queryKey: sessionKey(id) });
      const presentAt = present ? new Date().toISOString() : null;
      queryClient.setQueryData<VotingSessionDto>(
        sessionKey(id),
        (old) =>
          old && {
            ...old,
            tickets: old.tickets.map((seat) =>
              seat.id === ticketId ? { ...seat, presentAt } : seat,
            ),
          },
      );
      return ticketsGateway.setPresence(id, ticketId, present);
    },
    AFTER_REFUSAL_TOO,
  );
}

// --- Roll call ---------------------------------------------------------------------------------

export function useRollCallQr(id: string) {
  return useQuery({
    queryKey: [...sessionKey(id), 'qr'],
    queryFn: () => rollCallGateway.qr(id),
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (query) => {
      const qr = query.state.data;
      if (!qr || query.state.status === 'error') return 1_000;
      return Date.parse(qr.expiresAt) - Date.parse(qr.now) + 100;
    },
    refetchIntervalInBackground: true,
  });
}

export const useCheckIn = (id: string) =>
  useVotingChange((input: RollCallCheckInInput) => rollCallGateway.checkIn(id, input));

export const usePublishRollCall = (id: string) =>
  useVotingChange(() => rollCallGateway.publish(id));

// --- Guests ------------------------------------------------------------------------------------

const guestKey = (sessionId: string) => ['guest-vote', sessionId];

export function useGuestSession(sessionId: string, code: string) {
  return useQuery({
    queryKey: [...guestKey(sessionId), code],
    queryFn: () => guestGateway.get(sessionId, code),
    enabled: code !== '',
    refetchInterval: (query) =>
      query.state.data &&
      !query.state.data.votedAt &&
      query.state.data.status !== VotingSessionStatus.ENDED
        ? POLL_INTERVAL_MS
        : false,
  });
}

export const useSubmitGuestVote = (sessionId: string, code: string) =>
  useChange([guestKey(sessionId)], (input: Omit<SubmitVoteInput, 'ticketId'>) =>
    guestGateway.submit(sessionId, code, input),
  );

// --- Live updates for managers -----------------------------------------------------------------

type TicketPatch = Pick<VotingTicketDto, 'status' | 'signedInAt' | 'votedAt' | 'presentAt'>;

function isTicketEvent(data: unknown): data is TicketPatch & { ticketId: string } {
  return typeof data === 'object' && data !== null && 'ticketId' in data;
}

/** Keeps the manage screens current while members vote or check in. */
export function useSessionUpdates(id: string, enabled: boolean): void {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: sessionKey(id) });

  const patchTicket = (data: unknown) => {
    if (!isTicketEvent(data)) return;
    const { ticketId, status, signedInAt, votedAt, presentAt } = data;
    const patch = (ticket: VotingTicketDto) =>
      ticket.id === ticketId ? { ...ticket, status, signedInAt, votedAt, presentAt } : ticket;
    queryClient.setQueryData<VotingSessionDto>(
      sessionKey(id),
      (old) => old && { ...old, tickets: old.tickets.map(patch) },
    );
  };

  useEventSource(
    enabled ? sessionEventsUrl(id) : null,
    { 'ticket.updated': patchTicket, 'session.updated': refresh },
    refresh,
  );
}
