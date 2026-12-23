import type { CalendarLinkType } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';
import { useLinkedDates } from './api';
import { ItemList } from './components';

/** The calendar entries about one topic, opportunity, and so on. Shows nothing without any. */
export function LinkedDates({
  type,
  id,
  name,
}: {
  type: CalendarLinkType;
  id: string;
  name: string;
}) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { data } = useLinkedDates(type, id);
  const canAdd = can('calendar.manage');
  if (!data || (data.items.length === 0 && !canAdd)) return null;
  return (
    <section aria-labelledby="linked-dates" className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 id="linked-dates" className="text-lg font-semibold">
          {t('calendar.linkedDates')}
        </h2>
        {canAdd && (
          <Link
            to={`/calendar/new?${new URLSearchParams({ linkType: type, linkId: id, linkName: name })}`}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            {t('calendar.addDate')}
          </Link>
        )}
      </div>
      <ItemList items={data.items} />
    </section>
  );
}
