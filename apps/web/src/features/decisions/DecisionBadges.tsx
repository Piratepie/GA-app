import { DecisionSource, type DecisionSummaryDto, ProposalOutcome } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

export function OutcomeBadges({ decision }: { decision: DecisionSummaryDto }) {
  const { t } = useTranslation();
  const { outcome, isIncluded } = decision;
  return (
    <>
      {outcome && (
        <Badge variant={outcome === ProposalOutcome.ADOPTED ? 'success' : 'destructive'}>
          {t(`proposals.outcomes.${outcome}`)}
        </Badge>
      )}
      {!isIncluded && <Badge variant="destructive">{t('decisions.leftOut')}</Badge>}
    </>
  );
}

/** What came out of it in words, next to "Adopted" or "Rejected". */
export function useResultText(): (decision: DecisionSummaryDto) => string | null {
  const { t } = useTranslation();
  return ({ source, result, isWithoutWinner, isWithoutQuorum }) => {
    if (isWithoutQuorum) return t('decisions.noQuorum');
    if (isWithoutWinner) return t('decisions.noWinner');
    if (!result) return null;
    return source === DecisionSource.PAST ? result : t('decisions.winner', { name: result });
  };
}
