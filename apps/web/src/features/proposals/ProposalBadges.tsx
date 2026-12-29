import { ProposalOutcome, ProposalStatus, type ProposalSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

export function ProposalStatusBadges({ proposal }: { proposal: ProposalSummaryDto }) {
  const { t } = useTranslation();
  const { status, outcome } = proposal;
  return (
    <>
      {status !== ProposalStatus.PUBLISHED && (
        <Badge variant={status === ProposalStatus.RETURNED ? 'destructive' : 'secondary'}>
          {t(`proposals.status.${status}`)}
        </Badge>
      )}
      {outcome && (
        <Badge variant={outcome === ProposalOutcome.ADOPTED ? 'success' : 'destructive'}>
          {t(`proposals.outcomes.${outcome}`)}
        </Badge>
      )}
    </>
  );
}
