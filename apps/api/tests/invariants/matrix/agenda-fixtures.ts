import type { AgendaDto } from '@ga-app/shared';
import { apiAs } from '../../setup/api-client.js';
import { expectOk } from '../../setup/expect-ok.js';
import type { TestAppBundle } from '../../setup/test-app.js';

export interface AgendaFixtures {
  eventId: string;
  itemId: string;
  /** Somebody the chair added, so not one of the actors. */
  waitingId: string;
}

export const ITEM = { title: 'Opening' };

/** A published agenda with one item, which is being discussed. */
export async function createAgendaFixtures(
  bundle: TestAppBundle,
  eventId: string,
): Promise<AgendaFixtures> {
  const admin = await apiAs(bundle, 'admin');
  const path = `/agenda/${eventId}`;
  const { items } = await expectOk(admin<AgendaDto>('POST', `${path}/items`, ITEM));
  const itemId = items[0]?.id ?? '';
  await expectOk(admin('PUT', path, { isPublished: true }));
  await expectOk(admin('PUT', `${path}/current`, { itemId }));
  const { waiting } = await expectOk(
    admin<AgendaDto>('POST', `${path}/speakers`, { name: 'Guest' }),
  );
  return { eventId, itemId, waitingId: waiting[0]?.id ?? '' };
}
