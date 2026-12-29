import type { CalendarItemDto } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EditorLink } from '@/components/layout/editor-route';
import { buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { formatDay } from '@/lib/calendarDays';
import { cn } from '@/lib/cn';
import { formatPeriod } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { itemTitle, TYPE_STYLES } from './items';

/** Everything on one day. The month has room for a few, and on a phone only for marks. */
export function DayDialog({
  day,
  items,
  canAdd,
  onOpen,
  onClose,
}: {
  day: string;
  items: CalendarItemDto[];
  canAdd: boolean;
  onOpen: (item: CalendarItemDto) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-w-md"
        bodyClassName="space-y-3"
        footer={
          canAdd && (
            <div className="flex justify-end">
              <EditorLink
                to={`/calendar/new?day=${day}`}
                className={buttonVariants({ variant: 'outline' })}
              >
                <Plus className="size-4" aria-hidden="true" />
                {t('calendar.newHere')}
              </EditorLink>
            </div>
          )
        }
      >
        <DialogTitle>{formatDay(day)}</DialogTitle>
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                aria-haspopup="dialog"
                className="-mx-3 flex min-h-11 w-[calc(100%+1.5rem)] cursor-pointer items-start gap-3 rounded-control px-3 py-2.5 text-start hover:bg-workspace"
                onClick={() => onOpen(item)}
              >
                <span
                  aria-hidden="true"
                  className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', TYPE_STYLES[item.type])}
                />
                <span className="min-w-0">
                  <b className="block font-semibold wrap-anywhere">{itemTitle(item, t)}</b>
                  <span className="text-sm text-muted-foreground">
                    {[
                      item.isAllDay
                        ? t(`calendar.types.${item.type}`)
                        : formatPeriod(item.startsAt, item.endsAt, config.timezone),
                      item.location,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
