import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

export interface Step {
  id: string;
  title: string;
  /** One short fact, such as when it happened. */
  detail?: ReactNode;
  isDone?: boolean;
  /** Something has to change before it can go on. */
  isWrong?: boolean;
  /** A phone leaves it out, where only what goes on and what comes next have room. */
  isExtra?: boolean;
}

/**
 * Where something is on its way: what is done, what goes on, and what still comes. For steps in a
 * fixed order, such as a programme or an application.
 */
export function Steps({
  steps,
  currentId,
  start = 1,
  isRow = false,
  className,
}: {
  steps: Step[];
  currentId?: string | null;
  /** The number of the first one, when the ones before it are left out. */
  start?: number;
  /** Beside each other where there is room, for a few short steps. */
  isRow?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <ol start={start} className={cn(isRow && 'sm:flex', className)}>
      {steps.map(({ id, title, detail, isDone, isWrong, isExtra }, index) => {
        const isCurrent = id === currentId;
        const showsCheck = isDone && !isCurrent;
        const isLastOnPhone = steps.slice(index + 1).every((step) => step.isExtra);
        return (
          <li
            key={id}
            aria-current={isCurrent ? 'step' : undefined}
            className={cn(
              'relative flex gap-3 pb-4 last:pb-0',
              'before:absolute before:start-3 before:top-7 before:bottom-1 before:w-px before:bg-border last:before:hidden',
              isExtra && 'max-sm:hidden',
              isLastOnPhone && 'max-sm:pb-0 max-sm:before:hidden',
              isRow &&
                'sm:flex-1 sm:flex-col sm:gap-2 sm:pe-4 sm:pb-0 sm:before:start-8 sm:before:end-2 sm:before:top-3 sm:before:bottom-auto sm:before:h-px sm:before:w-auto',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums',
                isWrong
                  ? 'bg-danger-surface text-danger'
                  : isCurrent
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-workspace text-muted-foreground',
              )}
            >
              {isWrong ? (
                <X className="size-3.5" />
              ) : showsCheck ? (
                <Check className="size-3.5" />
              ) : (
                start + index
              )}
            </span>
            <div className="min-w-0 text-sm leading-6 wrap-anywhere">
              <p
                className={cn(
                  (isCurrent || isWrong) && 'font-bold',
                  showsCheck && 'text-muted-foreground',
                )}
              >
                {title}
                {showsCheck && <span className="sr-only"> ({t('common.done')})</span>}
              </p>
              {detail && (
                <div className="leading-5 text-muted-foreground tabular-nums">{detail}</div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
