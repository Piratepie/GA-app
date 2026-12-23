import { SMALL_GROUPS } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';

/** The name of a country or section, also when it is unknown or stands for the small ones. */
export function useGroupName(smallestGroup: number) {
  const { t } = useTranslation();
  return (name: string) =>
    name === SMALL_GROUPS
      ? t('statistics.smallGroups', { count: smallestGroup })
      : name || t('statistics.unknown');
}
