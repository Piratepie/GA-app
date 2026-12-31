import type { OpportunitySummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Cell, Rows, RowTitle } from '@/components/ui/rows';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { ApplicationStatusBadge, OpportunityStatusBadge } from './components';

/** Calls in columns: until when people can apply, how many did, and how far somebody is themselves. */
export function OpportunityRows({
  opportunities,
}: {
  opportunities: readonly OpportunitySummaryDto[];
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const time = (iso: string) => ({ time: formatDateTime(iso, config.timezone) });
  // Only who reads the applications gets their number
  const showsCount = opportunities.some(({ numOfApplications }) => numOfApplications);
  return (
    <Rows
      items={opportunities}
      names={[
        t('opportunities.columns.call'),
        t('columns.date'),
        showsCount ? t('opportunities.columns.applications') : '',
        t('columns.status'),
      ]}
      columns="lg:grid-cols-[minmax(0,1fr)_17rem_9rem_12rem]"
    >
      {(call) => (
        <>
          <RowTitle to={`/opportunities/${call.id}`}>{call.name}</RowTitle>
          <Cell>
            {(call.isDraft &&
              call.publishedSince &&
              t('publish.from', time(call.publishedSince))) ||
              (call.willOpenAt && t('opportunities.applyFrom', time(call.willOpenAt))) ||
              (!call.isClosed &&
                call.willCloseAt &&
                t('opportunities.applyUntil', time(call.willCloseAt)))}
          </Cell>
          <Cell>
            {call.numOfApplications
              ? t('opportunities.applicationCount', { count: call.numOfApplications })
              : null}
          </Cell>
          <div className="flex flex-wrap gap-1.5">
            <OpportunityStatusBadge opportunity={call} />
            {call.myApplicationStatus && (
              <ApplicationStatusBadge status={call.myApplicationStatus} />
            )}
          </div>
        </>
      )}
    </Rows>
  );
}
