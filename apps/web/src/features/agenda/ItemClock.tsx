import type { AgendaItemDto } from '@ga-app/shared';
import { type LucideIcon, Minus, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import type { AgendaMutation } from './queries';
import { SpeakingClock } from './SpeakingClock';

/** How long the assembly is busy with an item, against its planned minutes. */
export function ItemClock({
  item,
  change,
  className,
}: {
  item: AgendaItemDto;
  /** For the chair, who can plan more or less time. What comes after the item moves along. */
  change?: AgendaMutation | undefined;
  className?: string;
}) {
  const { t } = useTranslation();
  const { startedAt, minutes } = item;
  if (!startedAt) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-1" data-testid="item-clock">
      <span className={cn('me-1.5 text-muted-foreground', className)}>
        {t('agenda.clock.item')}
      </span>
      <SpeakingClock
        startedAt={startedAt}
        limitSeconds={minutes === null ? null : minutes * 60}
        {...(className && { className })}
      />
      {change && minutes !== null && (
        <>
          <MinuteButton
            icon={Minus}
            label={t('agenda.clock.less')}
            disabled={change.isPending || minutes <= 1}
            onClick={() => change.mutate({ action: 'setMinutes', item, minutes: minutes - 1 })}
          />
          <MinuteButton
            icon={Plus}
            label={t('agenda.clock.more')}
            disabled={change.isPending}
            onClick={() => change.mutate({ action: 'setMinutes', item, minutes: minutes + 1 })}
          />
        </>
      )}
    </div>
  );
}

function MinuteButton({
  icon: Icon,
  label,
  ...props
}: {
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button variant="ghost" size="icon" aria-label={label} title={label} {...props}>
      <Icon className="size-4" aria-hidden="true" />
    </Button>
  );
}
