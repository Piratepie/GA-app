import type { VotingSessionDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useFillFromWeights } from '../api';
import { useVotingWeights } from '../weights/api';

/** Fills the voter list with the National Organisations and the weights published for the event. */
export function WeightsSeats({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const weights = useVotingWeights(session.eventId);
  const fill = useFillFromWeights(session.id);
  const published = weights.data?.published;

  if (!session.eventId) {
    return <p className="text-sm text-muted-foreground">{t('voting.voters.weightsNoEvent')}</p>;
  }
  if (!published) {
    if (!weights.data) return null;
    return (
      <p className="text-sm text-muted-foreground">
        {t('voting.voters.weightsNotPublished')}{' '}
        <Link className="underline" to={`/voting/weights?event=${session.eventId}`}>
          {t('voting.weights.title')}
        </Link>
      </p>
    );
  }

  const seats = new Map(session.tickets.map((seat) => [seat.voterIdentifier, seat.weight]));
  const isStarted = published.rows.some((row) => seats.has(row.code));
  const isUpToDate = published.rows.every(
    (row) =>
      seats.get(row.code) === (row.weight === 0 ? undefined : session.isWeighted ? row.weight : 1),
  );
  // Added by hand, or of a National Organisation that is no longer on the list. Only a person can
  // tell which, so filling again leaves them alone.
  const codes = new Set(published.rows.map((row) => row.code));
  const otherSeats = session.tickets.filter((seat) => !codes.has(seat.voterIdentifier));
  return (
    <div className="space-y-2">
      {otherSeats.length > 0 && (
        <Alert variant="warning">
          {t('voting.voters.seatsNotInWeights', {
            count: otherSeats.length,
            seats: otherSeats.map((seat) => seat.label).join(', '),
          })}
        </Alert>
      )}
      {isStarted && !isUpToDate && (
        <Alert variant="warning">{t('voting.voters.weightsDiffer')}</Alert>
      )}
      <Button
        variant="outline"
        disabled={isUpToDate || fill.isPending}
        onClick={() =>
          fill.mutate(undefined, {
            onSuccess: ({ count }) => notify(t('voting.voters.saved', { count }), 'success'),
          })
        }
      >
        {t(isStarted ? 'voting.voters.updateFromWeights' : 'voting.voters.fillFromWeights')}
      </Button>
      <p className="text-sm text-muted-foreground">
        {t(
          isUpToDate
            ? 'voting.voters.weightsUpToDate'
            : session.isWeighted
              ? 'voting.voters.fillHint'
              : 'voting.voters.fillHintUnweighted',
        )}
      </p>
      {fill.error && <Alert variant="error">{errorMessage(fill.error)}</Alert>}
    </div>
  );
}
