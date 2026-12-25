import type { ApplicationStatus, OpportunitySummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

export function OpportunityStatusBadge({ opportunity }: { opportunity: OpportunitySummaryDto }) {
  const { t } = useTranslation();
  if (opportunity.archivedAt) return <Badge>{t('common.archived')}</Badge>;
  if (opportunity.isDraft) {
    return (
      <Badge>
        {t(opportunity.publishedSince ? 'topics.status.scheduled' : 'topics.status.draft')}
      </Badge>
    );
  }
  return opportunity.isClosed ? (
    <Badge>{t(opportunity.willOpenAt ? 'topics.status.notOpenYet' : 'topics.status.closed')}</Badge>
  ) : (
    <Badge variant="success">{t('topics.status.open')}</Badge>
  );
}

const APPLICATION_VARIANT = {
  PENDING: 'outline',
  APPROVED: 'success',
  REJECTED: 'destructive',
} as const;

export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  const { t } = useTranslation();
  return (
    <Badge variant={APPLICATION_VARIANT[status]}>
      {t(`opportunities.applicationStatus.${status}`)}
    </Badge>
  );
}
