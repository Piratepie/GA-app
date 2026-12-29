import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Icons are black on the ESN colours that are too light for white. */
const TONES = {
  blue: 'bg-esn-dark-blue text-white',
  pink: 'bg-esn-pink-fill text-white',
  cyan: 'bg-esn-cyan text-black',
  green: 'bg-esn-green text-black',
  orange: 'bg-esn-orange text-black',
  soft: 'bg-accent-surface text-accent-foreground',
} as const;
export type Tone = keyof typeof TONES;

/** What kind of thing something is, at a glance. The words next to it say the same. */
export function IconTile({ icon: Icon, tone = 'soft' }: { icon: LucideIcon; tone?: Tone }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-12 shrink-0 items-center justify-center rounded-control',
        TONES[tone],
      )}
    >
      <Icon className="size-6" />
    </span>
  );
}
