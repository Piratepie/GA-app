import type { DecisionSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

export function DecisionBadges({ decision }: { decision: DecisionSummaryDto }) {
  const { t } = useTranslation();
  const { reference, kind } = decision;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {reference && <Badge>{reference}</Badge>}
      <Badge variant="outline">{t(`decisions.kinds.${kind}`)}</Badge>
      <OutcomeBadges decision={decision} />
    </span>
  );
}

export function OutcomeBadges({ decision }: { decision: DecisionSummaryDto }) {
  const { t } = useTranslation();
  const { outcome, isIncluded } = decision;
  return (
    <>
      {outcome && (
        <Badge variant={outcome === 'ADOPTED' ? 'success' : 'destructive'}>
          {t(`proposals.outcomes.${outcome}`)}
        </Badge>
      )}
      {!isIncluded && <Badge variant="destructive">{t('decisions.leftOut')}</Badge>}
    </>
  );
}

/** What came out of it in words, when "Adopted" or "Rejected" does not say it all. */
export function useResultText(): (decision: DecisionSummaryDto) => string | null {
  const { t } = useTranslation();
  return ({ source, result, isWithoutWinner, isWithoutQuorum, outcome }) => {
    if (isWithoutQuorum) return t('decisions.noQuorum');
    if (isWithoutWinner) return t('decisions.noWinner');
    if (!result) return null;
    if (source === 'PAST') return result;
    return outcome ? null : t('decisions.winner', { name: result });
  };
}
