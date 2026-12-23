import type { BallotChoice, VoteReceiptDto, VotingBallotDto } from '@ga-app/shared';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/cn';
import { createRandomId } from '@/lib/randomId';
import { useErrorMessage } from '@/lib/useErrorMessage';

const ABSTAIN = 'abstain';

/** One radio group per ballot, a review step, and safe retries when the connection drops. */
export function BallotForm({
  ballots,
  seatLabel,
  onSubmit,
}: {
  ballots: VotingBallotDto[];
  seatLabel: string;
  onSubmit: (input: { idempotencyKey: string; choices: BallotChoice[] }) => Promise<VoteReceiptDto>;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [reviewing, setReviewing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Resending the same choices reuses the key, so a vote is never counted twice. Different choices
  // get a new key: the server then answers honestly if the first attempt did get through.
  const attempt = useRef<{ choices: string; key: string } | null>(null);

  const answered = ballots.filter((ballot) => answers[ballot.id]).length;
  const isComplete = answered === ballots.length;

  const submit = async () => {
    const choices = ballots.map((ballot) => {
      const answer = answers[ballot.id];
      return { ballotId: ballot.id, optionId: !answer || answer === ABSTAIN ? null : answer };
    });
    const fingerprint = JSON.stringify(choices);
    if (attempt.current?.choices !== fingerprint) {
      attempt.current = { choices: fingerprint, key: createRandomId() };
    }
    setSending(true);
    setError(null);
    try {
      await onSubmit({ idempotencyKey: attempt.current.key, choices });
      setReviewing(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const answerLabel = (ballot: VotingBallotDto) => {
    const answer = answers[ballot.id];
    return answer === ABSTAIN
      ? t('voting.abstain')
      : ballot.options.find((option) => option.id === answer)?.label;
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setReviewing(true);
      }}
    >
      {ballots.map((ballot) => (
        <Card key={ballot.id} className="p-5">
          <fieldset>
            <legend className="text-base font-semibold whitespace-pre-wrap text-foreground">
              {ballot.text}
            </legend>
            <div className="mt-3 space-y-2">
              {[...ballot.options, { id: ABSTAIN, label: t('voting.abstain') }].map((option) => (
                <label
                  key={option.id}
                  className={cn(
                    'flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-4 py-2 text-base',
                    answers[ballot.id] === option.id
                      ? 'border-primary bg-surface font-semibold'
                      : 'border-border hover:bg-surface',
                  )}
                >
                  <input
                    type="radio"
                    name={ballot.id}
                    value={option.id}
                    checked={answers[ballot.id] === option.id}
                    onChange={() => setAnswers((prev) => ({ ...prev, [ballot.id]: option.id }))}
                    className="h-5 w-5 shrink-0 accent-primary"
                  />
                  <span className="min-w-0 break-words">{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </Card>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t('voting.answered', { answered, total: ballots.length })}
        </p>
        <Button type="submit" size="lg" disabled={!isComplete} className="w-full sm:w-auto">
          {t('voting.submit')}
        </Button>
      </div>

      <Dialog open={reviewing} onOpenChange={(open) => !sending && setReviewing(open)}>
        <DialogContent>
          <DialogTitle>{t('voting.review.title')}</DialogTitle>
          <DialogDescription>
            {t('voting.review.description', { seat: seatLabel })}
          </DialogDescription>
          <dl className="mt-4 divide-y divide-border">
            {ballots.map((ballot) => (
              <div key={ballot.id} className="py-3">
                <dt className="text-sm text-muted-foreground">{ballot.text}</dt>
                <dd className="mt-0.5 font-semibold text-foreground">{answerLabel(ballot)}</dd>
              </div>
            ))}
          </dl>
          {error && (
            <Alert variant="error" className="mt-2">
              {error}
            </Alert>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" disabled={sending} onClick={() => setReviewing(false)}>
              {t('voting.review.back')}
            </Button>
            <Button disabled={sending} onClick={() => void submit()}>
              {sending ? t('voting.review.sending') : t('voting.review.confirm')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </form>
  );
}
