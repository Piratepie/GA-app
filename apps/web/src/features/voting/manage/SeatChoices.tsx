import type { VotingBallotDto, VotingTicketDto } from '@ga-app/shared';
import { type KeyboardEvent, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** Stands for an abstention, next to the real option ids. */
export const ABSTAIN = 'abstain';
/** Seat id to option id (or ABSTAIN). A seat that is missing did not vote. */
export type SeatChoiceMap = Readonly<Record<string, string>>;

/** One ballot of a show of hands, written down seat by seat. */
export function SeatChoices({
  ballot,
  seats,
  isWeighted,
  choices,
  onChange,
}: {
  ballot: VotingBallotDto;
  seats: readonly VotingTicketDto[];
  isWeighted: boolean;
  choices: SeatChoiceMap;
  onChange: (choices: SeatChoiceMap) => void;
}) {
  const { t } = useTranslation();
  const list = useRef<HTMLUListElement>(null);
  const options = [...ballot.options, { id: ABSTAIN, label: t('voting.abstain') }];
  const sorted = [...seats].sort((a, b) => a.label.localeCompare(b.label));
  const open = sorted.filter((seat) => !choices[seat.id]);
  const weightOf = (optionId: string) =>
    seats.reduce((sum, seat) => sum + (choices[seat.id] === optionId ? seat.weight : 0), 0);

  const choose = (seatId: string, optionId: string | undefined) => {
    const { [seatId]: _previous, ...rest } = choices;
    onChange(optionId ? { ...rest, [seatId]: optionId } : rest);
  };

  /** A number picks that option and moves on to the next seat; 0 clears the seat. */
  const onKeyDown = (event: KeyboardEvent, seatId: string, index: number) => {
    if (event.ctrlKey || event.metaKey || event.altKey || !/^\d$/.test(event.key)) return;
    const option = options[Number(event.key) - 1];
    if (event.key !== '0' && !option) return;
    event.preventDefault();
    choose(seatId, option?.id);
    const next = list.current?.children[index + 1];
    next?.querySelector<HTMLInputElement>('input:checked, input')?.focus();
  };

  return (
    <div className="space-y-3">
      <dl className="flex flex-wrap gap-2 text-sm" aria-live="polite">
        {options.map((option) => (
          <div key={option.id} className="rounded-lg border border-border px-3 py-1.5">
            <dt className="inline">{option.label}: </dt>
            <dd className="inline font-semibold tabular-nums">{weightOf(option.id)}</dd>
          </div>
        ))}
      </dl>

      {open.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">
            {t('voting.immediate.setRemaining', { count: open.length })}
          </span>
          {options.map((option) => (
            <Button
              key={option.id}
              variant="outline"
              size="sm"
              onClick={() =>
                onChange({
                  ...choices,
                  ...Object.fromEntries(open.map((seat) => [seat.id, option.id])),
                })
              }
            >
              {option.label}
            </Button>
          ))}
        </div>
      )}

      <p className="hidden text-sm text-muted-foreground md:block">
        {t('voting.immediate.keyboardHint')}
      </p>
      <ul ref={list} className="divide-y divide-border border-y border-border">
        {sorted.map((seat, index) => (
          <li key={seat.id} className="py-2">
            <fieldset
              className="flex flex-wrap items-center gap-2"
              onKeyDown={(event) => onKeyDown(event, seat.id, index)}
            >
              <legend className="contents">
                <span className="min-w-0 basis-full text-sm font-medium break-words sm:flex-1 sm:basis-0">
                  {seat.label}
                  {isWeighted && ` (${seat.weight})`}
                </span>
              </legend>
              {options.map((option) => (
                <label
                  key={option.id}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`${ballot.id}-${seat.id}`}
                    checked={choices[seat.id] === option.id}
                    onChange={() => choose(seat.id, option.id)}
                  />
                  {option.label}
                </label>
              ))}
              <Button
                variant="ghost"
                size="sm"
                className={choices[seat.id] ? '' : 'invisible'}
                aria-label={t('voting.immediate.clearSeat', { seat: seat.label })}
                onClick={() => choose(seat.id, undefined)}
              >
                {t('voting.immediate.clear')}
              </Button>
            </fieldset>
          </li>
        ))}
      </ul>
    </div>
  );
}
