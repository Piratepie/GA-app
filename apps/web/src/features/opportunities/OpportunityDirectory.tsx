import type { OpportunitySummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Directory, DirectoryEntry } from '@/components/ui/directory';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { ApplicationStatusBadge, OpportunityStatusBadge } from './components';

/** Calls beside each other: until when people can apply, and how far they are themselves. */
export function OpportunityDirectory({
  opportunities,
}: {
  opportunities: readonly OpportunitySummaryDto[];
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const time = (iso: string) => ({ time: formatDateTime(iso, config.timezone) });
  return (
    <Directory items={opportunities}>
      {(call) => {
        const facts = [
          call.isDraft && call.publishedSince && t('publish.from', time(call.publishedSince)),
          call.willOpenAt && t('opportunities.applyFrom', time(call.willOpenAt)),
          !call.isClosed &&
            call.willCloseAt &&
            t('opportunities.applyUntil', time(call.willCloseAt)),
          call.numOfApplications
            ? t('opportunities.applicationCount', { count: call.numOfApplications })
            : null,
        ].filter(Boolean);
        return (
          <DirectoryEntry title={call.name} to={`/opportunities/${call.id}`}>
            {facts.map((fact) => (
              <p key={String(fact)}>{fact}</p>
            ))}
            <div className="flex flex-wrap gap-1.5">
              <OpportunityStatusBadge opportunity={call} />
              {call.myApplicationStatus && (
                <ApplicationStatusBadge status={call.myApplicationStatus} />
              )}
            </div>
          </DirectoryEntry>
        );
      }}
    </Directory>
  );
}
