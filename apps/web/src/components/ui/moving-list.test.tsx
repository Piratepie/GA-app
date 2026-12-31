import { render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MovingList } from './moving-list';

const animate = vi.fn();
let isReduced = false;

beforeEach(() => {
  animate.mockClear();
  isReduced = false;
  vi.stubGlobal('matchMedia', () => ({ matches: isReduced }));
  HTMLElement.prototype.animate = animate;
  // Rows of 10 pixels
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.dataset.row ? [...(this.parentElement?.children ?? [])].indexOf(this) * 10 : 0;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const list = (ids: string[]) => (
  <MovingList>
    {ids.map((id) => (
      <li key={id} data-row={id}>
        {id}
      </li>
    ))}
  </MovingList>
);

it('marks a new row and slides the ones that move, but not the first time', () => {
  const { rerender } = render(list(['a', 'b']));
  expect(animate).not.toHaveBeenCalled();

  rerender(list(['new', 'a', 'b']));
  expect(animate).toHaveBeenCalledTimes(3);
  expect(animate.mock.calls[1]?.[0][0]).toEqual({ transform: 'translateY(-10px)' });
});

it('stays still for people who ask for less movement', () => {
  isReduced = true;
  const { rerender } = render(list(['a', 'b']));
  rerender(list(['b', 'a']));
  expect(animate).not.toHaveBeenCalled();
});
