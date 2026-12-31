import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Donut } from '@/components/ui/donut';
import { cn } from '@/lib/cn';

/** How many seats have voted, or are present, as a ring that fills up. */
export function Turnout({
  voted,
  total,
  counted,
  isLarge = false,
  children,
}: {
  voted: number;
  total: number;
  /** In words, when it is not the votes. Both together, so that they cannot disagree. */
  counted?: { label: string; text: string };
  /** For the big screen. */
  isLarge?: boolean;
  /** Below the number. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const label = counted?.label ?? t('voting.control.turnoutLabel');
  const percent = total === 0 ? 0 : Math.floor((voted / total) * 100);
  return (
    <div className={cn('flex flex-wrap items-center', isLarge ? 'gap-10' : 'gap-5')}>
      <Donut
        className={isLarge ? 'w-64' : 'w-28 shrink-0'}
        parts={[{ id: 'voted', label, value: voted, color: 'text-primary' }]}
        total={total}
      >
        <span className={cn('font-bold', isLarge ? 'text-5xl' : 'text-2xl')}>{percent}%</span>
      </Donut>
      <div className="min-w-0 space-y-1">
        <p className={cn('text-muted-foreground', isLarge ? 'text-2xl' : 'text-sm')}>{label}</p>
        <p
          className={cn('font-bold tabular-nums', isLarge ? 'text-5xl' : 'text-2xl')}
          aria-live="polite"
        >
          {counted?.text ?? t('voting.control.turnout', { voted, total })}
        </p>
        {children}
      </div>
    </div>
  );
}
