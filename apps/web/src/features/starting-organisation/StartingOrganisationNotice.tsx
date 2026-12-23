import type { StartingOrganisationDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

/** Above a list that is called out: where it starts, or how to pick that. */
export function StartingOrganisationNotice({
  data,
  isInList,
}: {
  data: StartingOrganisationDto;
  isInList: boolean;
}) {
  const { t } = useTranslation();
  const newest = data.picks[0];
  if (!newest && !data.canPick) return null;
  return (
    <p className="text-sm">
      {newest
        ? t(isInList ? 'startingCountry.startsAt' : 'startingCountry.notInList', {
            name: newest.name,
          })
        : t('startingCountry.notPicked')}{' '}
      <Link
        to={`/voting/starting-country?event=${data.event.id}`}
        className="font-semibold text-esn-cyan-text underline underline-offset-4"
      >
        {t(newest ? 'startingCountry.show' : 'startingCountry.pickNow')}
      </Link>
    </p>
  );
}
