import { beforeEach, describe, expect, it } from 'vitest';
import translation from '@/locales/en/translation.json';
import { FUNNY_TEXTS, hintText, readTurn, saveTurn, turnAfterClosing } from './texts';

const turns = Array.from({ length: 40 }, (_, turn) => turn);

describe('hintText', () => {
  it('starts with the most important reason and gives a joke every other time', () => {
    const iphone = turns.map((turn) => hintText(turn, { needsItForNotifications: true }));
    expect(iphone.slice(0, 5)).toEqual([
      'useful.notifications',
      'funny.tabs',
      'useful.oneTap',
      'funny.pointOfOrder',
      'useful.ownWindow',
    ]);
    for (const turn of turns) expect(iphone[turn]?.startsWith('funny.')).toBe(turn % 2 === 1);
    expect(new Set(iphone).size).toBe(3 + FUNNY_TEXTS.length);
  });

  it('only promises notifications where they need the app', () => {
    expect(turns.map((turn) => hintText(turn))).not.toContain('useful.notifications');
  });

  it('gives the assembly as the only reason in the week before it', () => {
    const texts = turns.map((turn) => hintText(turn, { isAssemblyNear: true }));
    expect(new Set(texts.filter((text) => text.startsWith('useful.')))).toEqual(
      new Set(['useful.assembly']),
    );
  });

  it('has words for every joke, and no words that nobody sees', () => {
    expect(Object.keys(translation.install.hint.funny)).toEqual([...FUNNY_TEXTS]);
  });
});

describe('the turn', () => {
  beforeEach(() => localStorage.clear());

  it('comes back with a reason after closing', () => {
    expect([4, 5].map(turnAfterClosing)).toEqual([6, 6]);
  });

  it('is remembered, and starts again when it cannot be read', () => {
    expect(readTurn()).toBe(0);
    saveTurn(7);
    expect(readTurn()).toBe(7);
    localStorage.setItem('install-hint-turn', 'x');
    expect(readTurn()).toBe(0);
  });
});
