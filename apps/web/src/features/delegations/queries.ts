import type {
  AnswerProxyInput,
  ReviewDelegationInput,
  SaveDelegationPayload,
  SignDelegationInput,
} from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { AFTER_REFUSAL_TOO, useChange } from '@/lib/useChange';
import { delegationsGateway } from './gateway';

const KEY = ['delegations'];
/** The voter lists compare themselves with the registrations. */
const CHANGES = [KEY, ['voting']];

/** The registrations for an event, or without one those for the current assembly. */
export function useDelegations(eventId: string) {
  return useQuery({
    queryKey: [...KEY, eventId],
    queryFn: () => delegationsGateway.list(eventId),
  });
}

function useDelegationChange<TInput, TOutput>(change: (input: TInput) => Promise<TOutput>) {
  return useChange(CHANGES, change, AFTER_REFUSAL_TOO);
}

export const useSaveDelegation = (eventId: string, organisationId: string) =>
  useDelegationChange((input: SaveDelegationPayload) =>
    delegationsGateway.save(eventId, organisationId, input),
  );

export const useSignDelegation = (id: string) =>
  useDelegationChange((input: SignDelegationInput) => delegationsGateway.sign(id, input));

export const useAnswerProxy = (id: string) =>
  useDelegationChange((input: AnswerProxyInput) => delegationsGateway.answerProxy(id, input));

export const useReviewDelegation = (id: string) =>
  useDelegationChange((input: ReviewDelegationInput) => delegationsGateway.review(id, input));

export const useDeleteDelegation = (id: string) =>
  useDelegationChange(() => delegationsGateway.delete(id));
