import { type ReactNode, useState } from 'react';
import { cn } from '@/lib/cn';

interface DonutPart {
  id: string;
  label: string;
  value: number;
  /** A `text-…` class, because the ring is drawn in the current colour. */
  color: string;
}

/** The part of the ring that stays open between two parts, in percent. */
const GAP = 0.8;
/** For the whole ring, so that a length is a percentage. */
const RING = { cx: 60, cy: 60, fill: 'none', pathLength: 100 } as const;

const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });

/**
 * Parts of a whole as a ring that starts at the top. The page always shows the same numbers as text
 * next to it, so screen readers skip this. Under the pointer, a part says in the middle what it is.
 */
export function Donut({
  parts,
  total = parts.reduce((sum, part) => sum + part.value, 0),
  mark,
  className,
  children,
}: {
  parts: readonly DonutPart[];
  /** When the parts do not fill the ring. */
  total?: number;
  /** How much of the ring the first part needs, from 0 to 1. */
  mark?: number | null;
  className?: string;
  /** In the middle. A small ring has no room for it, nor for what the pointer is on. */
  children?: ReactNode;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const shown = total > 0 ? parts.filter((part) => part.value > 0) : [];
  const isFull = total > 0 && shown.reduce((sum, part) => sum + part.value, 0) >= total;
  const active = children ? shown.find((part) => part.id === activeId) : undefined;
  // Thin around something in the middle, and thick without it.
  const strokeWidth = children ? 12 : 28;
  const ring = { ...RING, strokeWidth, r: 60 - strokeWidth / 2 };
  let end = 0;

  return (
    <div aria-hidden="true" className={cn('relative aspect-square shrink-0', className)}>
      <svg aria-hidden="true" viewBox="0 0 120 120" className="size-full -rotate-90">
        {!isFull && <circle {...ring} className="stroke-track" />}
        {shown.map((part) => {
          const start = end;
          const length = (part.value / total) * 100;
          end += length;
          const gap = shown.length > 1 ? Math.min(GAP, length / 2) : 0;
          return (
            <circle
              key={part.id}
              {...ring}
              strokeDasharray={`${length - gap} 100`}
              strokeDashoffset={-start}
              className={cn(
                'stroke-current transition-opacity',
                part.color,
                active && active.id !== part.id && 'opacity-35',
              )}
              onPointerEnter={() => setActiveId(part.id)}
              onPointerLeave={() => setActiveId(null)}
            />
          );
        })}
        {mark && (
          <line
            x1={112 - strokeWidth}
            x2={120}
            y1={60}
            y2={60}
            strokeWidth={2.5}
            className="stroke-foreground"
            transform={`rotate(${mark * 360} 60 60)`}
          />
        )}
      </svg>
      <div className="pointer-events-none absolute inset-[22%] flex flex-col items-center justify-center text-center leading-tight">
        {active ? (
          <>
            <span className="text-xl font-bold">{percent.format(active.value / total)}</span>
            <span className="line-clamp-2 text-xs wrap-anywhere text-muted-foreground">
              {active.label}
            </span>
          </>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
