import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { tabClass, tabRowClass } from '@/components/ui/tabs';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/cn';

/** Who votes, and for whom: two pages about one list, a click apart. */
export function VoterPages({ eventId }: { eventId: string | null | undefined }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  if (!can('voting.view') || !can('delegations.manage')) return null;
  const query = eventId ? `?${new URLSearchParams({ event: eventId })}` : '';
  const pages = [
    { to: '/voting/voters', label: t('voting.voters.title') },
    { to: '/voting/delegates', label: t('delegations.title') },
  ];
  return (
    <nav aria-label={t('voting.voters.pages')} className={tabRowClass}>
      {pages.map(({ to, label }) => (
        <NavLink key={to} to={`${to}${query}`} className={cn(tabClass, 'whitespace-nowrap')}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
