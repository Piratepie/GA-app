import type { AgendaItemDto } from '@ga-app/shared';

/** What was discussed is on record. The server decides again. */
export const canDeleteItem = ({ startedAt, isDone }: Pick<AgendaItemDto, 'startedAt' | 'isDone'>) =>
  startedAt === null && !isDone;
