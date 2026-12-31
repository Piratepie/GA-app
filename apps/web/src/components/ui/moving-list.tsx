import { type HTMLAttributes, useLayoutEffect, useRef } from 'react';

const TIMING = { duration: 280, easing: 'cubic-bezier(0.2, 0, 0, 1)' };

/**
 * An ordered or plain list that changes by itself. A row that gets another place slides there, and
 * a new one is marked for a moment, so that people can follow what happened. Give every row a
 * `data-row` with its id.
 */
export function MovingList({
  as: List = 'ul',
  ...props
}: HTMLAttributes<HTMLElement> & { as?: 'ul' | 'ol' }) {
  const list = useRef<HTMLUListElement & HTMLOListElement>(null);
  const places = useRef<Map<string, number> | null>(null);

  // After every render: the rows are the children, so only the page knows when they change.
  useLayoutEffect(() => {
    if (!list.current) return;
    const before = places.current;
    const now = new Map<string, number>();
    const isStill = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
    for (const row of list.current.children) {
      if (!(row instanceof HTMLElement) || !row.dataset.row) continue;
      const top = row.offsetTop - list.current.offsetTop;
      now.set(row.dataset.row, top);
      if (!before || isStill) continue;
      const old = before.get(row.dataset.row);
      if (old === undefined) {
        // A block has a fill of its own, which would hide that of the row.
        (row.querySelector('article') ?? row).animate(
          [{ backgroundColor: 'var(--accent-surface)' }, {}],
          { duration: 1600, easing: 'ease-out' },
        );
      } else if (old !== top) {
        row.animate([{ transform: `translateY(${old - top}px)` }, { transform: 'none' }], TIMING);
      }
    }
    places.current = now;
  });

  return <List ref={list} {...props} />;
}
