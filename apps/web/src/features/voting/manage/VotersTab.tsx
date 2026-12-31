import type { VotingSessionDto } from '@ga-app/shared';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { buttonVariants } from '@/components/ui/button';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Note } from '@/components/ui/note';
import { tableHead, tableLines } from '@/components/ui/rows';
import { Segments } from '@/components/ui/segments';
import { apiUrl } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { canExportVoters, canInVote, VotingAction } from '../domain/access';
import { SEAT_FILTERS, type SeatFilter, shownSeats } from '../domain/seats';
import { isOver } from '../domain/session';
import { AddSeats } from './AddSeats';
import { RegisteredVoters } from './RegisteredVoters';
import { hasStatus, SeatRow } from './SeatRow';

/** Who may vote in this vote: every seat, how many votes it has and who uses them. */
export function VotersTab({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<SeatFilter>('all');
  const isLocked = session.startsAt !== null || session.resultsPublished;
  const isFinished = isOver(session);
  const isEmpty = session.tickets.length === 0;
  const tickets = shownSeats(session.tickets, filter, search);
  const filters = (Object.keys(SEAT_FILTERS) as SeatFilter[])
    .filter((id) => id !== 'notVoted' || hasStatus(session))
    .map((id) => ({
      id,
      label: t(`voting.voters.filters.${id}`),
      count: shownSeats(session.tickets, id, '').length,
    }))
    // Nothing to look at behind a zero, except for the one that is open.
    .filter(({ id, count }) => id === 'all' || id === filter || count > 0);
  const addSeats = !isLocked && canInVote(session, VotingAction.SetUp) && (
    <DetailDialog title={t('voting.voters.addSection')} variant={isEmpty ? 'default' : 'outline'}>
      <AddSeats session={session} />
    </DetailDialog>
  );

  return (
    <section className="space-y-5">
      {canInVote(session, VotingAction.ChangeSeats) && !isFinished && session.eventId && (
        <RegisteredVoters session={session} />
      )}
      {isEmpty && <EmptyState>{t('voting.voters.empty')}</EmptyState>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {!isEmpty && (
          <>
            <Input
              id="seat-search"
              type="search"
              aria-label={t('voting.voters.search')}
              placeholder={t('voting.voters.search')}
              className="w-full sm:w-64"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {filters.length > 1 && (
              <Segments
                label={t('voting.voters.filter')}
                value={filter}
                options={filters}
                onChange={setFilter}
              />
            )}
          </>
        )}
        {/* In one place, so that the dialog stays open when the first seats arrive. */}
        <div className={cn('flex flex-wrap items-center gap-2', !isEmpty && 'ms-auto')}>
          {!isEmpty && canExportVoters(session) && (
            <a
              className={buttonVariants({ variant: 'outline' })}
              href={apiUrl(`/voting-sessions/${session.id}/voters/export`)}
              download
            >
              <Download className="size-4" aria-hidden="true" />
              {t('voting.voters.export')}
            </a>
          )}
          {addSeats}
        </div>
      </div>
      {isLocked && <Note>{t(isFinished ? 'voting.manage.locked' : 'voting.voters.locked')}</Note>}
      {isEmpty ? null : tickets.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">{t('common.noResults')}</p>
      ) : (
        <table className={cn(tableLines, 'text-start')}>
          <thead>
            <tr className={cn(tableHead, 'max-sm:wrap-anywhere *:text-start')}>
              <th scope="col">{t('voting.voters.seat')}</th>
              <th scope="col">{t('voting.voters.whoVotes')}</th>
              {session.isWeighted && (
                <th scope="col" className="text-end! max-sm:hidden">
                  {t('voting.voters.weight')}
                </th>
              )}
              {hasStatus(session) && (
                <th scope="col" className="max-sm:hidden">
                  {t('voting.voters.status')}
                </th>
              )}
              <th scope="col">
                <span className="sr-only">{t('common.moreActions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((ticket) => (
              <SeatRow key={ticket.id} session={session} ticket={ticket} isLocked={isLocked} />
            ))}
          </tbody>
          {session.isWeighted && tickets.length === session.tickets.length && (
            <tfoot className="max-sm:hidden">
              <tr className="font-semibold *:px-3 *:py-2 sm:*:px-4">
                <th scope="row" colSpan={2} className="text-start">
                  {t('voting.voters.total')}
                </th>
                <td className="text-end tabular-nums">
                  {tickets.reduce((sum, { weight }) => sum + weight, 0).toLocaleString()}
                </td>
                <td colSpan={hasStatus(session) ? 2 : 1} />
              </tr>
            </tfoot>
          )}
        </table>
      )}
    </section>
  );
}
