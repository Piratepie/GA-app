import type { PublishWeightsInput, VotingWeightsDto } from '@ga-app/shared';
import { apiDelete, apiGet, apiPut } from '@/lib/api';

const ofEvent = (eventId: string) => `/voting-weights/${eventId}`;

export const weightsGateway = {
  get: (eventId: string) => apiGet<VotingWeightsDto>(ofEvent(eventId)),
  publish: (eventId: string, input: PublishWeightsInput) =>
    apiPut<VotingWeightsDto>(ofEvent(eventId), input),
  withdraw: (eventId: string) => apiDelete(ofEvent(eventId)),
};
