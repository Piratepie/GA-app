import type { DelegationDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';

export const personLabel = ({ name, section }: { name: string; section: string }) =>
  [name, section].filter(Boolean).join(', ');

/** Everybody who represents the organisation. Often there is one, who also casts the vote. */
export function Representatives({ delegation }: { delegation: DelegationDto }) {
  const { t } = useTranslation();
  const { delegates, voter } = delegation;
  if (!delegates.some(({ id }) => id !== voter?.id)) return null;
  return (
    <div className="space-y-1 text-sm">
      <p className="font-semibold">{t('delegations.delegates')}</p>
      <ul className="space-y-1 text-muted-foreground">
        {delegates.map((person) => (
          <li key={person.id} className="wrap-anywhere">
            {personLabel(person)}
          </li>
        ))}
      </ul>
    </div>
  );
}
