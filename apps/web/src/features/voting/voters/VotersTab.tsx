import type { VotingSessionDto } from '@ga-app/shared';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { apiUrl } from '@/lib/basePath';
import { isOver } from '../domain/session';
import { votersOf, votersPath } from '../domain/voterList';
import { useVotingAccess } from '../useVotingAccess';
import { AddSeats } from './AddSeats';
import { SeatTable } from './SeatTable';

/** Who may vote in this vote. Those of an event come from its list, where they are kept. */
export function VotersTab({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { canManage } = useVotingAccess();
  const list = votersOf(session);
  const isEmpty = list.seats.length === 0;
  const canChangeList = canManage && !list.isOfEvent && !session.startsAt;
  const where = session.startsAt
    ? t(isOver(session) ? 'voting.voters.copyOver' : 'voting.voters.copyOpen')
    : list.isOfEvent && t('voting.voters.fromEvent');

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="max-w-prose min-w-0 text-sm text-muted-foreground">
          {isEmpty && <EmptyState>{t('voting.voters.empty')}</EmptyState>}
          {where && <p>{where}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {session.eventId && !session.startsAt && (
            <Link
              to={votersPath(session.eventId)}
              className={buttonVariants({ variant: isEmpty && canManage ? 'default' : 'outline' })}
            >
              {t('voting.voters.openList')}
            </Link>
          )}
          {!isEmpty && (session.startsAt || !list.isOfEvent) && (
            <a
              className={buttonVariants({ variant: 'outline' })}
              href={apiUrl(`/voting-sessions/${session.id}/voters/export`)}
              download
            >
              <Download className="size-4" aria-hidden="true" />
              {t('voting.voters.export')}
            </a>
          )}
          {canChangeList && <AddSeats list={list} />}
        </div>
      </div>
      {!isEmpty && <SeatTable list={list} session={session} canRemove={canChangeList} />}
    </section>
  );
}
