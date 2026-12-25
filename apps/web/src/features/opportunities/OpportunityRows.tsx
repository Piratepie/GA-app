import type { OpportunitySummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { EntryList, EntryRow } from '@/components/ui/entry-list';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { ApplicationStatusBadge, OpportunityStatusBadge } from './components';

export function OpportunityRows({ opportunities }: { opportunities: OpportunitySummaryDto[] }) {
  return (
    <EntryList>
      {opportunities.map((opportunity) => (
        <li key={opportunity.id}>
          <OpportunityRow opportunity={opportunity} />
        </li>
      ))}
    </EntryList>
  );
}

function OpportunityRow({ opportunity }: { opportunity: OpportunitySummaryDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const time = (iso: string) => ({ time: formatDateTime(iso, config.timezone) });
  const isOpen = !opportunity.archivedAt && !opportunity.isDraft && !opportunity.isClosed;
  return (
    <EntryRow
      title={opportunity.name}
      to={`/opportunities/${opportunity.id}`}
      badges={
        <>
          {!isOpen && <OpportunityStatusBadge opportunity={opportunity} />}
          {opportunity.myApplicationStatus && (
            <ApplicationStatusBadge status={opportunity.myApplicationStatus} />
          )}
        </>
      }
      facts={[
        opportunity.isDraft &&
          opportunity.publishedSince &&
          t('publish.from', time(opportunity.publishedSince)),
        opportunity.willOpenAt && t('opportunities.applyFrom', time(opportunity.willOpenAt)),
        !opportunity.isClosed &&
          opportunity.willCloseAt &&
          t('opportunities.applyUntil', time(opportunity.willCloseAt)),
        opportunity.numOfApplications !== undefined &&
          t('opportunities.applicationCount', { count: opportunity.numOfApplications }),
      ]}
    />
  );
}
