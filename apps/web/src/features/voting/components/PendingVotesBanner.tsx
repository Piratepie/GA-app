import { ArrowRight, Vote } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { formatOpening } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { usePendingVotes } from '../queries';

/** Every vote somebody still has to take part in, with the way to its ballot. The user's event stream keeps it current. */
export function PendingVotesBanner() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { data } = usePendingVotes();
  const sessions = data?.sessions ?? [];
  const count = sessions.reduce((sum, session) => sum + session.tickets.length, 0);
  if (count === 0) return null;
  return (
    <section aria-labelledby="pending-votes">
      <h2
        id="pending-votes"
        className="flex items-center gap-2 text-sm font-bold text-accent-foreground"
      >
        <Vote className="size-4 shrink-0" aria-hidden="true" />
        {t('voting.toCast', { count })}
      </h2>
      <ul className="divide-y divide-border">
        {sessions.map(({ sessionId, name, endsAt, tickets }) => (
          <li
            key={sessionId}
            className="flex items-center justify-between gap-4 pt-2 pb-3 last:pb-1 not-first:pt-3"
          >
            <div className="min-w-0">
              <h3 className="font-sans text-lg leading-snug font-semibold wrap-anywhere">
                <Link to={`/voting/${sessionId}`} className="hover:underline">
                  {name}
                </Link>
              </h3>
              <p className="text-sm wrap-anywhere text-muted-foreground">
                {t('voting.toCastFor', { seats: tickets.map(({ label }) => label).join(', ') })}{' '}
                {t('voting.when.closes', { time: formatOpening(endsAt, config.timezone) })}
              </p>
            </div>
            <Link
              to={`/voting/${sessionId}`}
              aria-label={`${t('voting.voteNow')}: ${name}`}
              className={buttonVariants({ className: 'shrink-0' })}
            >
              {t('voting.voteNow')}
              <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
