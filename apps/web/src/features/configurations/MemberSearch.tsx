import type { UserSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { PersonSearch } from '@/components/PersonSearch';

/** Finds one member, for those who may look up all members. */
export function MemberSearch(props: {
  id: string;
  selected: UserSummaryDto | null;
  onSelect: (member: UserSummaryDto | null) => void;
}) {
  const { t } = useTranslation();
  return <PersonSearch {...props} label={t('configurations.findMember')} path="/users" />;
}
