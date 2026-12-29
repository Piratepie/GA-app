import type { StartingOrganisationPickDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '@/lib/dates';

/** From how many countries it was picked, by whom and when, and why when it was not the first. */
export function PickFacts({ pick }: { pick: StartingOrganisationPickDto }) {
  const { t } = useTranslation();
  return (
    <>
      <p className="text-muted-foreground">
        {t('startingCountry.pickedBy', {
          name: pick.pickedBy ?? t('startingCountry.formerMember'),
          time: formatDateTime(pick.pickedAt),
          count: pick.organisations.length,
        })}
      </p>
      {pick.reason && <p>{t('startingCountry.reasonWas', { reason: pick.reason })}</p>}
    </>
  );
}
