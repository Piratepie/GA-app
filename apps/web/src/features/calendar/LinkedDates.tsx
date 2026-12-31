import type { CalendarLinkType } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { EditorLink } from '@/components/layout/editor-route';
import { buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';
import { ShortItemList } from './components';
import { useLinkedDates } from './queries';

/** The calendar entries about one topic, opportunity, and so on. Shows nothing without any. */
export function LinkedDates({
  type,
  id,
  name,
  isReadOnly = false,
}: {
  type: CalendarLinkType;
  id: string;
  name: string;
  /** For a page where adding a date is not what people come for. They can do it in the calendar. */
  isReadOnly?: boolean;
}) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { data } = useLinkedDates(type, id);
  const canAdd = can('calendar.manage') && !isReadOnly;
  if (!data || (data.items.length === 0 && !canAdd)) return null;
  const addDate = canAdd && (
    <EditorLink
      to={`/calendar/new?${new URLSearchParams({ linkType: type, linkId: id, linkName: name })}`}
      className={buttonVariants({ variant: 'link' })}
    >
      {t('calendar.addDate')}
    </EditorLink>
  );
  if (data.items.length === 0) return addDate;
  return (
    <section aria-labelledby="linked-dates" className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 id="linked-dates" className="text-lg font-semibold">
          {t('calendar.linkedDates')}
        </h2>
        {addDate}
      </div>
      <ShortItemList items={data.items} />
    </section>
  );
}
