import { describe, expect, it } from 'vitest';
import { isAtLeft, sliceAngle, sliceColor, wheelRotation } from './wheel';

const COLORS = 5;

describe('the wheel', () => {
  it('stops with the arrow in the picked slice, for every slice', () => {
    for (const count of [1, 2, 7, 45]) {
      for (let index = 0; index < count; index++) {
        const rotation = wheelRotation(index, count, 3);
        const atTheTop = (((-rotation % 360) + 360) % 360) / sliceAngle(count);
        expect(Math.floor(atTheTop)).toBe(index);
      }
    }
  });

  it('always turns forward, by several turns', () => {
    expect(wheelRotation(44, 45, 2) - wheelRotation(0, 45, 1)).toBeGreaterThan(4 * 360);
    expect(wheelRotation(44, 45, 1)).toBeGreaterThan(4 * 360);
  });

  it('gives neighbours different colours', () => {
    for (let count = 2; count <= 100; count++) {
      const colors = Array.from({ length: count }, (_, i) => sliceColor(i, count, COLORS));
      colors.forEach((color, i) => {
        expect(color, `${i} of ${count}`).not.toBe(colors[(i + 1) % count]);
      });
    }
  });

  it('knows which names would be upside down', () => {
    for (const right of [0, 90, 180, 360, -270, 3 * 360 + 10]) expect(isAtLeft(right)).toBe(false);
    for (const left of [181, 270, -90, 5 * 360 - 45]) expect(isAtLeft(left)).toBe(true);
    // The picked name stands at the top, also after the rounding of many turns.
    expect(isAtLeft(2.5 * sliceAngle(7) + wheelRotation(2, 7, 9))).toBe(false);
  });
});
