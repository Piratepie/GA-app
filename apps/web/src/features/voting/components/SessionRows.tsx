import type { VotingSessionSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { RowActions, Rows, RowTitle } from '@/components/ui/rows';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useEventOptions } from '@/lib/useEventOptions';
import { goesOn, inOrder } from '../domain/sessionOrder';
import { usePendingVotes } from '../queries';
import { SessionStatusBadge, SessionTypeBadge } from './SessionBadges';
import { VoteProgress } from './VoteProgress';

/**
 * Votes in columns: what, how people vote, how far it is, the state, and the ballot for who still
 * has to vote. What goes on comes first.
 */
export function SessionRows({
  sessions,
  isSearch = false,
}: {
  sessions: readonly VotingSessionSummaryDto[];
  /** Among the votes of all years, the event says more than how far each one is. */
  isSearch?: boolean;
}) {
  const { t } = useTranslation();
  const events = new Map(useEventOptions().map(({ id, name }) => [id, name]));
  const pending = usePendingVotes().data?.sessions;
  return (
    <Rows
      items={inOrder(sessions)}
      names={[
        t('voting.columns.vote'),
        t('voting.columns.type'),
        t(isSearch ? 'voting.eventFilter' : 'voting.columns.progress'),
        t('voting.columns.status'),
        '',
      ]}
      columns="lg:grid-cols-[minmax(0,1fr)_7rem_16rem_12rem_6rem]"
    >
      {(session) => {
        const seats = pending?.find(({ sessionId }) => sessionId === session.id)?.tickets;
        return (
          <>
            {/* Who works on a vote needs its controls; the ballot has a button of its own. */}
            <RowTitle to={`/voting/${session.id}${session.canManage ? '/manage' : ''}`}>
              {session.name}
            </RowTitle>
            <div className="flex">
              <SessionTypeBadge type={session.type} />
            </div>
            <div className="min-w-0 text-sm wrap-anywhere max-lg:basis-full max-lg:empty:hidden">
              {isSearch ? (
                events.get(session.eventId ?? '')
              ) : (
                <VoteProgress session={session} seats={seats} />
              )}
            </div>
            <div className="min-w-0 space-y-1 text-sm text-muted-foreground">
              <SessionStatusBadge session={session} />
              <When session={session} />
            </div>
            <RowActions>
              {seats && (
                <Link
                  to={`/voting/${session.id}`}
                  aria-label={`${t('voting.voteNow')}: ${session.name}`}
                  className={buttonVariants()}
                >
                  {t('voting.voteNow')}
                </Link>
              )}
            </RowActions>
          </>
        );
      }}
    </Rows>
  );
}

function When({ session }: { session: VotingSessionSummaryDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { endsAt, plannedOpening, timezone } = session;
  const moment = plannedOpening?.startsAt ?? endsAt;
  if (!moment) return null;
  const time = formatDateTime(moment, plannedOpening ? config.timezone : timezone);
  const key = plannedOpening ? 'opens' : goesOn(session) ? 'closes' : 'closed';
  return <p>{t(`voting.when.${key}`, { time })}</p>;
}
