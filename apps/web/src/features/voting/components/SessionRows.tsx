import type { VotingSessionSummaryDto } from '@ga-app/shared';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { Cell, type Column, Nothing, RowActions, Rows, RowTitle } from '@/components/ui/rows';
import { nextSort } from '@/lib/sort';
import { useEventOptions } from '@/lib/useEventOptions';
import { sorted, type VoteSort } from '../domain/sessionOrder';
import { voteMoment } from '../domain/voteMoment';
import { usePendingVotes } from '../queries';
import { useVotingAccess } from '../useVotingAccess';
import { SessionStatusBadge, SessionTypeBadge } from './SessionBadges';
import { When } from './When';

/**
 * Votes in columns: what it is about, how people vote, how many questions, when, and whether it is
 * open. The ones that wait for somebody stand out, with the way to the ballot. Nothing here may
 * ask the server something for each vote.
 */
export function SessionRows({
  sessions,
  isSearch = false,
}: {
  sessions: readonly VotingSessionSummaryDto[];
  /** Among the votes of all years, the event matters too. */
  isSearch?: boolean;
}) {
  const { t } = useTranslation();
  const events = new Map(useEventOptions().map(({ id, name }) => [id, name]));
  const { canCheck } = useVotingAccess();
  const pending = usePendingVotes().data?.sessions;
  const [sort, setSort] = useState<VoteSort | null>(null);
  const sortable = (by: VoteSort['by']): Pick<Column, 'sort'> => ({
    sort: {
      direction: sort?.by === by ? sort.direction : null,
      onClick: () => setSort(nextSort(sort, by)),
    },
  });
  const seatsFor = (id: string) =>
    pending
      ?.find(({ sessionId }) => sessionId === id)
      ?.tickets.map(({ label }) => label)
      .join(', ');
  return (
    <Rows
      items={sorted(sessions, sort)}
      names={[
        { name: t('voting.columns.vote'), ...sortable('name') },
        { name: t('voting.columns.type'), ...sortable('type') },
        { name: t('voting.columns.questions'), isNumber: true },
        { name: t('voting.columns.when'), ...sortable('date') },
        t('voting.columns.status'),
      ]}
      columns="lg:grid-cols-[minmax(0,1fr)_9rem_5rem_9rem_16rem]"
      isMarked={({ id }) => seatsFor(id) !== undefined}
    >
      {(session) => {
        const seats = seatsFor(session.id);
        return (
          <>
            {/* Who works on a vote needs its controls; the ballot has a button of its own. */}
            <div className="min-w-0 space-y-0.5 max-lg:basis-full">
              <RowTitle to={`/voting/${session.id}${canCheck ? '/manage' : ''}`}>
                {session.name}
              </RowTitle>
              <p className="line-clamp-1 text-sm wrap-anywhere text-muted-foreground empty:hidden">
                {isSearch ? events.get(session.eventId ?? '') : session.description}
              </p>
              {seats && (
                <p className="text-sm font-semibold wrap-anywhere">
                  {t('voting.votingAs', { seat: seats })}
                </p>
              )}
            </div>
            <div className="flex">
              <SessionTypeBadge type={session.type} />
            </div>
            <Cell isNumber>
              {session.numOfBallots > 0 ? (
                <>
                  <span aria-hidden="true" className="max-lg:hidden">
                    {session.numOfBallots}
                  </span>
                  <span className="lg:sr-only">
                    {t('voting.questionCount', { count: session.numOfBallots })}
                  </span>
                </>
              ) : (
                <Nothing />
              )}
            </Cell>
            <Cell>{voteMoment(session) ? <When session={session} /> : <Nothing />}</Cell>
            <div className="flex items-center justify-between gap-3 max-lg:grow">
              <SessionStatusBadge session={session} />
              {seats && (
                <RowActions>
                  <Link
                    to={`/voting/${session.id}`}
                    aria-label={`${t('voting.voteNow')}: ${session.name}`}
                    className={buttonVariants()}
                  >
                    {t('voting.voteNow')}
                    <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                </RowActions>
              )}
            </div>
          </>
        );
      }}
    </Rows>
  );
}
