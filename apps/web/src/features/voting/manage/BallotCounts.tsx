import type { VotingSessionDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { ABSTAIN } from '../domain/abstain';

/** One number for each option, and their sum, which cannot be more than all votes together. */
export function BallotCounts({
  ballot,
  counts,
  maxWeight,
  onChange,
}: {
  ballot: VotingSessionDto['ballots'][number];
  counts: Record<string, string>;
  maxWeight: number;
  onChange: (optionId: string, count: string) => void;
}) {
  const { t } = useTranslation();
  const sum = Object.values(counts).reduce((total, count) => total + Number(count || 0), 0);
  return (
    <>
      <div className="divide-y divide-border border-y border-border">
        {[...ballot.options, { id: ABSTAIN, label: t('voting.abstain') }].map((option) => {
          const inputId = `count-${ballot.id}-${option.id}`;
          return (
            <div
              key={option.id}
              className="grid grid-cols-[minmax(0,1fr)_6rem] items-center gap-3 py-2"
            >
              <label htmlFor={inputId} className="min-w-0 wrap-anywhere">
                {option.label}
              </label>
              <Input
                id={inputId}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                className="text-end text-lg font-semibold tabular-nums"
                value={counts[option.id] ?? '0'}
                onChange={(event) => onChange(option.id, event.target.value)}
              />
            </div>
          );
        })}
      </div>
      <p
        className={cn(
          'text-end text-sm tabular-nums',
          sum > maxWeight ? 'font-semibold text-danger' : 'text-muted-foreground',
        )}
      >
        {t('voting.immediate.sum', { sum, total: maxWeight })}
      </p>
    </>
  );
}
