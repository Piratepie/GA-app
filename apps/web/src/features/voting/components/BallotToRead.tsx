import type { VotingBallotDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { BallotQuestion, MajorityHint, useBallotOptions } from './BallotOption';

/** A ballot for who cannot vote in it: the question, when an option wins and what there is to choose. */
export function BallotToRead({
  ballot,
  actions,
}: {
  ballot: VotingBallotDto;
  /** Beside the question, for who can change it. */
  actions?: ReactNode;
}) {
  const optionsOf = useBallotOptions();
  return (
    <section className="min-w-0">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0">
          <BallotQuestion ballot={ballot} />
        </h2>
        {actions}
      </div>
      <MajorityHint majority={ballot.majority} />
      <ol className="mt-2 ps-3">
        {optionsOf(ballot).map((option, index) => (
          <li key={option.id} className="flex items-center gap-3 py-1.5">
            <span
              aria-hidden="true"
              className="grid size-5 shrink-0 place-items-center rounded-sm bg-workspace text-xs font-semibold tabular-nums"
            >
              {index + 1}
            </span>
            <span className="min-w-0 wrap-anywhere">{option.label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
