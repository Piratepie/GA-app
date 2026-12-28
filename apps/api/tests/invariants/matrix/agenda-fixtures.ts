import type { AgendaAmendmentListDto, AgendaDto } from '@ga-app/shared';
import { apiAs } from '../../setup/api-client.js';
import { expectOk } from '../../setup/expect-ok.js';
import type { TestAppBundle } from '../../setup/test-app.js';

export interface AgendaFixtures {
  eventId: string;
  itemId: string;
  /** Somebody the chair added, so not one of the actors. */
  waitingId: string;
  /** The same, with a question. */
  questionId: string;
  /** A procedural proposal of somebody else, which is being heard. */
  motionId: string;
  /** Of the administrator, because only its author can withdraw one. */
  amendmentId: string;
}

export const ITEM = { title: 'Opening' };
export const AMENDMENT = { itemId: null, text: 'Add an item about travel' };

/** A published agenda with one item, which is being discussed. */
export async function createAgendaFixtures(
  bundle: TestAppBundle,
  eventId: string,
): Promise<AgendaFixtures> {
  const admin = await apiAs(bundle, 'admin');
  const path = `/agenda/${eventId}`;
  const { items } = await expectOk(admin<AgendaDto>('POST', `${path}/items`, ITEM));
  const itemId = items[0]?.id ?? '';
  await expectOk(admin('POST', `${path}/publications`, { stage: 'PROVISIONAL' }));
  await expectOk(admin('PUT', `${path}/current`, { itemId }));
  await expectOk(admin('POST', `${path}/speakers`, { name: 'Guest' }));
  const { waiting } = await expectOk(
    admin<AgendaDto>('POST', `${path}/speakers`, {
      name: 'Guest',
      kind: 'QUESTION',
      title: 'A question',
    }),
  );
  const { motions } = await expectOk(
    admin<AgendaDto>('POST', `${path}/motions`, { kind: 'HOLD_VOTE', name: 'Guest' }),
  );
  const motionId = motions.waiting[0]?.id ?? '';
  await expectOk(admin('PUT', `${path}/motions/${motionId}`, { status: 'OPEN' }));
  const { amendments } = await expectOk(
    admin<AgendaAmendmentListDto>('POST', `${path}/amendments`, {
      ...AMENDMENT,
      text: 'Another one',
    }),
  );
  return {
    eventId,
    itemId,
    waitingId: waiting[0]?.id ?? '',
    questionId: waiting[1]?.id ?? '',
    motionId,
    amendmentId: amendments[0]?.id ?? '',
  };
}
