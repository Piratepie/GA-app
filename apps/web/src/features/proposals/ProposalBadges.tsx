import type { ProposalSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

export function ProposalBadges({ proposal }: { proposal: ProposalSummaryDto }) {
  const { t } = useTranslation();
  const { reference, kind } = proposal;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {reference && <Badge>{reference}</Badge>}
      <Badge variant="outline">{t(`proposals.kinds.${kind}`)}</Badge>
      <ProposalStatusBadges proposal={proposal} />
    </span>
  );
}

export function ProposalStatusBadges({ proposal }: { proposal: ProposalSummaryDto }) {
  const { t } = useTranslation();
  const { status, outcome } = proposal;
  return (
    <>
      {status !== 'PUBLISHED' && (
        <Badge variant={status === 'RETURNED' ? 'destructive' : 'secondary'}>
          {t(`proposals.status.${status}`)}
        </Badge>
      )}
      {outcome && (
        <Badge variant={outcome === 'ADOPTED' ? 'success' : 'destructive'}>
          {t(`proposals.outcomes.${outcome}`)}
        </Badge>
      )}
    </>
  );
}
