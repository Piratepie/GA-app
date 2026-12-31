import type { PracticeActionDto, PracticePersonDto, RehearsalStatusDto } from '@ga-app/shared';
import { apiDelete, apiGet, apiPost } from '@/lib/api';

/** In the real app. */
export const rehearsalGateway = {
  status: () => apiGet<RehearsalStatusDto>('/rehearsal'),
  /** One that is running is thrown away and replaced. */
  start: () => apiPost<RehearsalStatusDto>('/rehearsal'),
  end: () => apiDelete('/rehearsal'),
};

/** Inside the practice GA. */
export const practiceGateway = {
  people: () => apiGet<{ people: PracticePersonDto[] }>('/practice/people'),
  enter: (personId: string) => apiPost<void>('/practice/enter', { personId }),
  /** `path` says what the practice people do, and where. */
  act: (path: string) => apiPost<PracticeActionDto>(`/practice${path}`),
  currentEventId: async () =>
    (await apiGet<{ event: { id: string } | null }>('/agenda')).event?.id ?? null,
};
