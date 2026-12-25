import type { GoogleCalendarDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { useGoogleCalendars } from './api';

const DAY_MS = 24 * 60 * 60_000;

/** Google not answering for an hour solves itself; a changed address does not. */
const needsAttention = ({ problem, refreshedAt }: GoogleCalendarDto) =>
  problem === 'NOT_FOUND' ||
  (problem !== null && Date.now() - new Date(refreshedAt).getTime() > DAY_MS);

/** For the team, because nobody looks at the page of the linked calendars by themselves. */
export function GoogleCalendarWarning() {
  const { t } = useTranslation();
  const { data } = useGoogleCalendars();
  const names = data?.calendars.filter(needsAttention).map(({ name }) => name) ?? [];
  if (names.length === 0) return null;
  return (
    <Alert variant="warning">
      {t('calendar.google.warning', { names: names.join(', ') })}{' '}
      <Link to="/calendar/google" className="font-medium underline underline-offset-4">
        {t('calendar.google.warningLink')}
      </Link>
    </Alert>
  );
}
