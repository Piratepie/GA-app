import type { BallotChoice, VoteReceiptDto, VotingBallotDto } from '@ga-app/shared';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { choiceClass } from '@/components/ui/choice';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/cn';
import { createRandomId } from '@/lib/randomId';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { ABSTAIN } from '../domain/abstain';
import { BallotQuestion, MajorityHint, useBallotOptions } from './BallotOption';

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
  const optionsOf = useBallotOptions();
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

  const answerLabel = (ballot: VotingBallotDto) =>
    optionsOf(ballot).find((option) => option.id === answers[ballot.id])?.label;

  return (
    <form
      className="space-y-8"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setReviewing(true);
      }}
    >
      {ballots.map((ballot) => {
        const field = (
          <BallotField
            ballot={ballot}
            answer={answers[ballot.id]}
            onChange={(answer) => setAnswers((prev) => ({ ...prev, [ballot.id]: answer }))}
          />
        );
        return <div key={ballot.id}>{field}</div>;
      })}
      <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2">
        {ballots.length > 1 && (
          <p className="text-muted-foreground" aria-live="polite">
            {t('voting.answered', { answered, total: ballots.length })}
          </p>
        )}
        <Button type="submit" size="lg" disabled={!isComplete} className="max-sm:w-full">
          {t('voting.submit')}
        </Button>
      </div>

      <ReviewDialog
        open={reviewing}
        seatLabel={seatLabel}
        ballots={ballots}
        answerOf={answerLabel}
        isSending={sending}
        error={error}
        onConfirm={() => void submit()}
        onClose={() => setReviewing(false)}
      />
    </form>
  );
}

function BallotField({
  ballot,
  answer,
  onChange,
}: {
  ballot: VotingBallotDto;
  answer: string | undefined;
  onChange: (answer: string) => void;
}) {
  const optionsOf = useBallotOptions();
  return (
    <fieldset className="min-w-0">
      <legend>
        <BallotQuestion ballot={ballot} />
      </legend>
      <MajorityHint ballot={ballot} />
      <div className="mt-4 grid gap-2">
        {optionsOf(ballot).map((option) => (
          <label key={option.id} className={cn(choiceClass, 'min-h-13 text-lg')}>
            <input
              type="radio"
              name={ballot.id}
              value={option.id}
              checked={answer === option.id}
              onChange={() => onChange(option.id)}
              className="size-5 shrink-0 accent-primary"
            />
            <span className="min-w-0 wrap-anywhere">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Everything once more before it is sent, because a vote cannot be changed. */
function ReviewDialog({
  open,
  seatLabel,
  ballots,
  answerOf,
  isSending,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  seatLabel: string;
  ballots: VotingBallotDto[];
  answerOf: (ballot: VotingBallotDto) => string | undefined;
  isSending: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && !isSending && onClose()}>
      <DialogContent
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={isSending} onClick={onClose}>
              {t('voting.review.back')}
            </Button>
            <Button disabled={isSending} onClick={onConfirm}>
              {isSending ? t('voting.review.sending') : t('voting.review.confirm')}
            </Button>
          </div>
        }
      >
        <DialogTitle>{t('voting.review.title')}</DialogTitle>
        <DialogDescription>{t('voting.review.description', { seat: seatLabel })}</DialogDescription>
        <dl className="mt-4">
          {ballots.map((ballot) => (
            <div key={ballot.id} className="py-3">
              <dt className="text-sm wrap-anywhere text-muted-foreground">{ballot.text}</dt>
              <dd className="mt-0.5 font-semibold wrap-anywhere text-foreground">
                {answerOf(ballot)}
              </dd>
            </div>
          ))}
        </dl>
        {error && (
          <Alert variant="error" className="mt-2">
            {error}
          </Alert>
        )}
      </DialogContent>
    </Dialog>
  );
}
