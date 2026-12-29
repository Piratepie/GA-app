import type { VotingBallotDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { BallotQuestion, MajorityHint, useBallotOptions } from './BallotOption';

/** A ballot to read: the question, when an option wins and what can be chosen. */
export function BallotCard({ ballot, actions }: { ballot: VotingBallotDto; actions?: ReactNode }) {
  const optionsOf = useBallotOptions();
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-sans">
            <BallotQuestion ballot={ballot} />
          </h2>
          <MajorityHint ballot={ballot} />
        </div>
        {actions}
      </div>
      <ol className="mt-3 space-y-2">
        {optionsOf(ballot).map((option, place) => (
          <li key={option.id} className="flex items-center gap-3 text-lg">
            <Badge aria-hidden="true" className="w-7 justify-center">
              {place + 1}
            </Badge>
            <span className="min-w-0 wrap-anywhere">{option.label}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
