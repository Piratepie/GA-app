import { type GoogleCalendarDto, GoogleCalendarProblem } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useGoogleCalendars } from './queries';

const DAY_MS = 24 * 60 * 60_000;

/** Google not answering for an hour solves itself; a changed address does not. */
const needsAttention = ({ problem, refreshedAt }: GoogleCalendarDto) =>
  problem === GoogleCalendarProblem.NOT_FOUND ||
  (problem !== null && Date.now() - new Date(refreshedAt).getTime() > DAY_MS);

/** For the team, because nobody opens the linked calendars by themselves. */
export function GoogleCalendarWarning({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const { data } = useGoogleCalendars();
  const names = data?.calendars.filter(needsAttention).map(({ name }) => name) ?? [];
  if (names.length === 0) return null;
  return (
    <Alert variant="warning">
      {t('calendar.google.warning', { names: names.join(', ') })}{' '}
      <Button variant="link" className="px-0" onClick={onOpen}>
        {t('calendar.google.warningLink')}
      </Button>
    </Alert>
  );
}
