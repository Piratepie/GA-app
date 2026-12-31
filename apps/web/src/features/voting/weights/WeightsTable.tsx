import type { VotingWeightRow } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { tableHead, tableLines } from '@/components/ui/rows';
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
  const number = 'px-3 py-2 text-right tabular-nums sm:px-4';
  return (
    <div className="space-y-3">
      {/* "relative" keeps the caption for screen readers inside, or it makes the page wider. */}
      <div className="relative overflow-x-auto">
        <table className={tableLines}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className={tableHead}>
              <th scope="col" className="text-left">
                {t('voting.weights.organisation')}
              </th>
              <th scope="col" className="text-right">
                {t('voting.weights.sections')}
              </th>
              <th scope="col" className="text-right">
                {t('voting.weights.votes')}
              </th>
              <th scope="col" className="text-right">
                {t('voting.weights.share')}
              </th>
            </tr>
          </thead>
          <tbody>
            {voters.map((row) => (
              <tr key={row.code}>
                <th
                  scope="row"
                  className="px-3 py-2 text-left sm:px-4 font-medium hyphens-auto wrap-anywhere"
                >
                  {row.name}
                </th>
                <td className={number}>{row.sectionCount}</td>
                <td className={number}>{row.weight.toLocaleString()}</td>
                <td className={number}>{formatShare(row.weight, totalWeight)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <th scope="row" className="px-3 py-2 text-left sm:px-4">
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
      <p className="text-sm text-muted-foreground">{t('voting.weights.exact')}</p>
    </div>
  );
}
