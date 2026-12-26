import { dayIn } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useCalendar } from './api';
import { ItemList } from './components';
import { addDays, daysOf } from './days';

const SHOWN = 4;
const DAYS_AHEAD = 400;

/** What comes first, for the dashboard. */
export function NextDates() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const errorMessage = useErrorMessage();
  const now = new Date();
  const today = dayIn(config.timezone, now);
  const { data, error, isLoading } = useCalendar(today, addDays(today, DAYS_AHEAD));
  // Of a weekly meeting in a Google Calendar only the first time, or it would hide the deadlines
  const seen = new Set<string>();
  const next = data?.items
    .filter((item) =>
      item.isAllDay
        ? daysOf(item, config.timezone).last >= today
        : new Date(item.endsAt ?? item.startsAt) >= now,
    )
    .filter(({ source, name, calendarName }) => {
      if (source !== 'GOOGLE') return true;
      const key = `${calendarName}\n${name}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, SHOWN);

  return (
    <section aria-labelledby="next-dates" className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 id="next-dates" className="text-xl font-bold">
          {t('calendar.next')}
        </h2>
        <Link to="/calendar" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          {t('calendar.all')}
        </Link>
      </div>
      {isLoading && <Skeleton className="h-24 w-full" />}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {next?.length === 0 && (
        <p className="py-2 text-sm text-muted-foreground">{t('calendar.empty')}</p>
      )}
      {next && <ItemList items={next} />}
    </section>
  );
}
