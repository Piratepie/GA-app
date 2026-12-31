import type { BallotChoice, VoteReceiptDto, VotingBallotDto } from '@ga-app/shared';
import { CheckCheck } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { createRandomId } from '@/lib/randomId';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { ABSTAIN } from '../domain/abstain';
import { BallotQuestion, ballotList, MajorityHint, useBallotOptions } from './BallotOption';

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
  const [showsMissing, setShowsMissing] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Resending the same choices reuses the key, so a vote is never counted twice. Different choices
  // get a new key: the server then answers honestly if the first attempt did get through.
  const attempt = useRef<{ choices: string; key: string } | null>(null);

  const answered = ballots.filter((ballot) => answers[ballot.id]).length;
  const missing = ballots.find((ballot) => !answers[ballot.id]);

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
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setShowsMissing(missing !== undefined);
        if (missing) {
          event.currentTarget.querySelector<HTMLElement>(`input[name="${missing.id}"]`)?.focus();
        } else setReviewing(true);
      }}
    >
      <div className={ballotList}>
        {ballots.map((ballot) => (
          <BallotField
            key={ballot.id}
            ballot={ballot}
            answer={answers[ballot.id]}
            isMissing={showsMissing && !answers[ballot.id]}
            onChange={(answer) => setAnswers((prev) => ({ ...prev, [ballot.id]: answer }))}
          />
        ))}
      </div>
      <div className="flex flex-col items-center gap-2 text-center">
        <Button type="submit" size="lg">
          {t('voting.submit')}
          <CheckCheck className="size-4" aria-hidden="true" />
        </Button>
        <p className="text-sm text-muted-foreground">
          {ballots.length > 1 && (
            <span aria-live="polite">
              {t('voting.answered', { answered, total: ballots.length })}.{' '}
            </span>
          )}
          {t('voting.cannotChange')}
        </p>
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
  isMissing,
  onChange,
}: {
  ballot: VotingBallotDto;
  answer: string | undefined;
  /** Somebody wanted to send the vote without this answer. */
  isMissing: boolean;
  onChange: (answer: string) => void;
}) {
  const { t } = useTranslation();
  const options = useBallotOptions()(ballot);
  return (
    <fieldset className="min-w-0">
      <legend>
        <BallotQuestion ballot={ballot} />
      </legend>
      <MajorityHint majority={ballot.majority} />
      {isMissing && (
        <p role="alert" className="mt-2 text-sm font-semibold text-destructive">
          {t('voting.chooseFirst')}
        </p>
      )}
      <div className="mt-1">
        {options.map((option) => (
          <label
            key={option.id}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3 py-2 hover:bg-surface has-checked:font-medium"
          >
            <input
              type="radio"
              name={ballot.id}
              value={option.id}
              checked={answer === option.id}
              onChange={() => onChange(option.id)}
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
              <CheckCheck className="size-4" aria-hidden="true" />
            </Button>
          </div>
        }
      >
        <DialogTitle>{t('voting.review.title')}</DialogTitle>
        <DialogDescription>{t('voting.review.description', { seat: seatLabel })}</DialogDescription>
        <dl className="mt-4 divide-y divide-border border-y border-border">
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
