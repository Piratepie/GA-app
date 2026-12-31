import type { AgendaDto } from '@ga-app/shared';

type Visibility = Pick<AgendaDto, 'event' | 'exists' | 'isPublished' | 'canManage'>;

/** Not every event has an agenda, and a draft is only for the team. */
export const isAgendaShown = ({ event, exists, isPublished, canManage }: Visibility) =>
  event !== null && exists && (isPublished || canManage);

/** The text for somebody who gets no agenda. */
export function whyNoAgenda({ event, exists }: Visibility) {
  if (!event) return 'agenda.noEvent' as const;
  return exists ? ('agenda.notPublished' as const) : ('agenda.none' as const);
}
