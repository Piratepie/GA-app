import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { formatDate } from '@/lib/dates';

const OLD_AFTER_MONTHS = 6;

/**
 * Tells administrators that nobody updated the app for a long time. It only looks at the date of
 * this build, so no other server hears that this installation exists.
 */
export function OldVersionNotice({ builtAt = import.meta.env.VITE_BUILT_AT }) {
  const { t } = useTranslation();
  const oldFrom = new Date(builtAt);
  oldFrom.setUTCMonth(oldFrom.getUTCMonth() + OLD_AFTER_MONTHS);
  // Also nothing when the date is unknown, as in tests
  if (!(new Date() >= oldFrom)) return null;

  return (
    <Alert variant="info" title={t('dashboard.oldVersion.title', { date: formatDate(builtAt) })}>
      <p>{t('dashboard.oldVersion.text')}</p>
      <a
        href="https://github.com/Piratepie/GA-app/releases"
        target="_blank"
        rel="noreferrer"
        className="font-semibold text-esn-cyan-text underline underline-offset-4"
      >
        {t('dashboard.oldVersion.releases')}
      </a>
    </Alert>
  );
}
