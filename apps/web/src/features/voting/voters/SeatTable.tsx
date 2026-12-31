import type { SeatListDto, VotingSessionDto } from '@ga-app/shared';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ListSearch } from '@/components/ListSearch';
import { tableHead, tableLines } from '@/components/ui/rows';
import { cn } from '@/lib/cn';
import { SEAT_FILTERS, type SeatFilter, shownSeats } from '../domain/seats';
import { isOver } from '../domain/session';
import { useRegisteredVoters } from '../queries';
import { hasStatus, SeatRow } from './SeatRow';

/** Every seat: who uses it, how many votes it has and, during a vote, whether it voted. */
export function SeatTable({
  list,
  session,
  canRemove,
  leading,
}: {
  list: SeatListDto;
  /** The vote whose page this is. Without it, the list of an event for all its votes. */
  session?: VotingSessionDto;
  canRemove: boolean;
  /** In front of the search field. */
  leading?: ReactNode;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<SeatFilter>('all');
  const { seats, isWeighted } = list;
  const proxies = useProxies(list, session);
  const totalWeight = seats.reduce((sum, { weight }) => sum + weight, 0);
  const showsStatus = session !== undefined && hasStatus(session);
  const shown = shownSeats(seats, filter, search);
  const filters = (Object.keys(SEAT_FILTERS) as SeatFilter[])
    .filter((id) => id !== 'notVoted' || (showsStatus && session?.startsAt))
    .map((id) => ({
      id,
      label: t(`voting.voters.filters.${id}`),
      count: shownSeats(seats, id, '').length,
    }))
    // Nothing to look at behind a zero, except for the one that is open.
    .filter(({ id, count }) => id === 'all' || id === filter || count > 0);

  return (
    <div>
      <ListSearch
        leading={leading}
        label={t('voting.voters.search')}
        filterLabel={t('voting.voters.filter')}
        search={search}
        onSearch={setSearch}
        filter={filter}
        filters={filters}
        onFilter={setFilter}
      >
        {!session && (
          <p className="text-sm text-muted-foreground">
            {t('voting.voters.seatCount', { count: seats.length })}
          </p>
        )}
      </ListSearch>
      {shown.length === 0 ? (
        <p role="status" className="py-6 text-sm text-muted-foreground">
          {t('common.noResults')}
        </p>
      ) : (
        <table className={cn(tableLines, 'text-start')}>
          <thead>
            <tr className={cn(tableHead, 'max-sm:wrap-anywhere *:text-start')}>
              <th scope="col">{t('voting.voters.seat')}</th>
              <th scope="col">{t('voting.voters.whoVotes')}</th>
              {isWeighted && (
                <th scope="col" className="text-end! max-sm:hidden">
                  {t('voting.voters.share')}
                </th>
              )}
              {showsStatus && (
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
            {shown.map((seat) => (
              <SeatRow
                key={seat.id}
                list={list}
                {...(session && { session })}
                seat={seat}
                totalWeight={totalWeight}
                proxyHolder={proxies.get(seat.voterIdentifier)}
                canRemove={canRemove}
              />
            ))}
          </tbody>
          {isWeighted && shown.length === seats.length && (
            <tfoot className="max-sm:hidden">
              <tr className="font-semibold ">
                <th scope="row" colSpan={2} className="text-start">
                  {t('voting.voters.total')}
                </th>
                <td className="text-end tabular-nums">100%</td>
                <td colSpan={showsStatus ? 2 : 1} />
              </tr>
            </tfoot>
          )}
        </table>
      )}
    </div>
  );
}

/** Which seats somebody uses with a proxy. After a vote, its list no longer says how it was. */
function useProxies(list: SeatListDto, session?: VotingSessionDto): ReadonlyMap<string, string> {
  const { data } = useRegisteredVoters(list.id);
  if (!data || !list.isOfEvent || (session && isOver(session))) return new Map();
  return new Map(data.proxies.map((proxy) => [proxy.voterIdentifier, proxy.proxyHolder]));
}
