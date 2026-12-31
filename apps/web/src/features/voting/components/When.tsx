import { useTranslation } from 'react-i18next';
import { formatDateTime, formatOpening, formatWeekday } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { type HasMoment, voteMoment } from '../domain/voteMoment';

/** When a vote opens, closes or closed. */
export function When({ session }: { session: HasMoment & { timezone: string | null } }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const moment = voteMoment(session);
  if (!moment) return null;
  const zone = moment.kind === 'opens' ? config.timezone : session.timezone;
  const today = formatOpening(moment.at, zone);
  // The hour only matters for today and for what still has to happen.
  const isToday = today !== formatDateTime(moment.at, zone);
  const isPast = moment.kind === 'since' || moment.kind === 'closed';
  return (
    <>
      {t(`voting.when.${moment.kind}`, {
        time: isPast && !isToday ? formatWeekday(moment.at, zone) : today,
      })}
    </>
  );
}
