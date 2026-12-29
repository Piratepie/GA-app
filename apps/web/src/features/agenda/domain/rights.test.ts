import type { AgendaDto, MotionDto, SpeakerDto } from '@ga-app/shared';
import { expect, it } from 'vitest';
import { plenaryRights } from './rights';

const agenda = (changes: Partial<AgendaDto> = {}) =>
  ({
    currentItemId: 'item',
    canManage: false,
    canPropose: true,
    waiting: [],
    motions: { open: null, waiting: [], handled: [] },
    ...changes,
  }) as unknown as AgendaDto;
const nothing = { mayRespond: false, mayPropose: false, mayFinishItem: false };

it('lets a delegate respond and propose once', () => {
  expect(plenaryRights(agenda(), false)).toEqual({
    ...nothing,
    mayRespond: true,
    mayPropose: true,
  });
  const waiting = [{ isOwn: true, type: 'RESPONSE' } as SpeakerDto];
  const motions = { open: null, waiting: [{ isOwn: true } as MotionDto], handled: [] };
  expect(plenaryRights(agenda({ waiting, motions }), false)).toEqual(nothing);
});

it('lets nobody do anything between two items', () => {
  expect(plenaryRights(agenda({ currentItemId: null, canManage: true }), false)).toEqual(nothing);
});

it('lets only the chair finish an item, and a blocked member not respond', () => {
  expect(plenaryRights(agenda({ canManage: true }), false).mayFinishItem).toBe(true);
  expect(plenaryRights(agenda(), true).mayRespond).toBe(false);
});
