import type { VotingSessionDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';

/** When a vote opens and closes by itself, for who votes and who runs it. */
export function PlannedTimes({ session: { plannedOpening } }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  if (!plannedOpening) return null;
  return (
    <p>
      {t('voting.plan.summary', {
        start: formatDateTime(plannedOpening.startsAt, config.timezone),
        end: formatDateTime(plannedOpening.endsAt, config.timezone),
      })}
    </p>
  );
}
