import type { VotingWeightRow } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { formatShare } from '@/lib/formatShare';

export function WeightsTable({
  caption,
  rows,
  totalWeight,
}: {
  /** Read out by screen readers. */
  caption: string;
  rows: readonly VotingWeightRow[];
  totalWeight: number;
}) {
  const { t } = useTranslation();
  const voters = rows.filter((row) => row.hasVotingRight);
  const others = rows.filter((row) => !row.hasVotingRight);
  const sections = voters.reduce((sum, row) => sum + row.sectionCount, 0);
  const number = 'py-2 pl-2 text-right sm:pl-3 tabular-nums';
  return (
    <div className="space-y-3">
      {/* "relative" keeps the caption for screen readers inside, or it makes the page wider. */}
      <div className="relative overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th scope="col" className="py-2 text-left font-medium">
                {t('voting.weights.organisation')}
              </th>
              <th scope="col" className={`${number} font-medium`}>
                {t('voting.weights.sections')}
              </th>
              <th scope="col" className={`${number} font-medium`}>
                {t('voting.weights.votes')}
              </th>
              <th scope="col" className={`${number} font-medium`}>
                {t('voting.weights.share')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {voters.map((row) => (
              <tr key={row.code}>
                <th scope="row" className="py-2 text-left font-medium hyphens-auto wrap-anywhere">
                  {row.name}
                </th>
                <td className={number}>{row.sectionCount}</td>
                <td className={number}>{row.weight.toLocaleString()}</td>
                <td className={number}>{formatShare(row.weight, totalWeight)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-border font-semibold">
              <th scope="row" className="py-2 text-left">
                {t('voting.weights.total', { count: voters.length })}
              </th>
              <td className={number}>{sections}</td>
              <td className={number}>{totalWeight.toLocaleString()}</td>
              <td className={number}>{formatShare(totalWeight, totalWeight)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {others.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {t('voting.weights.withoutVote', { names: others.map((row) => row.name).join(', ') })}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{t('voting.weights.exact')}</p>
    </div>
  );
}
