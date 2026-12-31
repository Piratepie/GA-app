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
import { ABSTAIN } from '../domain/abstain';
import { BallotQuestion, MajorityHint, useBallotOptions } from './BallotOption';

/** One radio group per ballot, a review step, and safe retries when the connection drops. */
export function BallotForm({
  ballots,
  seatLabel,
  isCompact = false,
  onSubmit,
}: {
  ballots: VotingBallotDto[];
  seatLabel: string;
  /** On the Now page, where the whole ballot has to fit on a phone. */
  isCompact?: boolean;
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
      className="space-y-4"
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
            isCompact={isCompact}
            answer={answers[ballot.id]}
            onChange={(answer) => setAnswers((prev) => ({ ...prev, [ballot.id]: answer }))}
          />
        );
        return isCompact ? (
          <div key={ballot.id}>{field}</div>
        ) : (
          <Card key={ballot.id}>{field}</Card>
        );
      })}
      <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2">
        {!isCompact && ballots.length > 1 && (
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
  isCompact,
  answer,
  onChange,
}: {
  ballot: VotingBallotDto;
  isCompact: boolean;
  answer: string | undefined;
  onChange: (answer: string) => void;
}) {
  const optionsOf = useBallotOptions();
  return (
    <fieldset className="min-w-0">
      <legend>
        <BallotQuestion ballot={ballot} isSmall={isCompact} />
      </legend>
      <MajorityHint ballot={ballot} />
      <div className={cn('-mx-3', isCompact ? 'mt-1' : 'mt-3')}>
        {optionsOf(ballot).map((option) => (
          <label
            key={option.id}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3 py-2 text-lg hover:bg-workspace has-checked:bg-accent-surface has-checked:font-bold has-focus-visible:outline-2 has-focus-visible:outline-ring"
          >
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
