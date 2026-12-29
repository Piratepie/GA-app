import { CalendarSource, dayIn } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Section } from '@/components/layout/Section';
import { buttonVariants } from '@/components/ui/button';
import { NotLoaded } from '@/components/ui/not-loaded';
import { addDays } from '@/lib/calendarDays';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { ShortItemList } from './components';
import { daysOf } from './days';
import { useCalendar } from './queries';

const SHOWN = 3;
const DAYS_AHEAD = 400;

/** What comes first, for the dashboard. */
export function NextDates() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const now = new Date();
  const today = dayIn(config.timezone, now);
  const { data, error } = useCalendar(today, addDays(today, DAYS_AHEAD));
  // Of a weekly meeting in a Google Calendar only the first time, or it would hide the deadlines
  const seen = new Set<string>();
  const next = data?.items
    .filter((item) =>
      item.isAllDay
        ? daysOf(item, config.timezone).last >= today
        : new Date(item.endsAt ?? item.startsAt) >= now,
    )
    .filter(({ source, name, calendarName }) => {
      if (source !== CalendarSource.GOOGLE) return true;
      const key = `${calendarName}\n${name}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, SHOWN);

  return (
    <Section
      title={t('calendar.next')}
      actions={
        <Link to="/calendar" className={buttonVariants({ variant: 'link' })}>
          {t('calendar.all')}
        </Link>
      }
    >
      {!data && <NotLoaded error={error} className="h-24" />}
      {next?.length === 0 && (
        <p className="py-2 text-sm text-muted-foreground">{t('calendar.empty')}</p>
      )}
      {next && <ShortItemList items={next} />}
    </Section>
  );
}
