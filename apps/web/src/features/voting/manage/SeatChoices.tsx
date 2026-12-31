import type { VotingBallotDto, VotingTicketDto } from '@ga-app/shared';
import { type KeyboardEvent, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { choiceClass } from '@/components/ui/choice';
import { cn } from '@/lib/cn';
import { formatShare } from '@/lib/formatShare';
import { ABSTAIN } from '../domain/abstain';
import type { SeatChoiceMap } from '../domain/handCount';

/** One ballot of a show of hands, written down seat by seat. */
export function SeatChoices({
  ballot,
  seats,
  isWeighted,
  choices,
  onChange,
}: {
  ballot: VotingBallotDto;
  /** In the order in which they are called out. */
  seats: readonly VotingTicketDto[];
  isWeighted: boolean;
  choices: SeatChoiceMap;
  onChange: (choices: SeatChoiceMap) => void;
}) {
  const { t } = useTranslation();
  const list = useRef<HTMLUListElement>(null);
  const options = [...ballot.options, { id: ABSTAIN, label: t('voting.abstain') }];
  const open = seats.filter((seat) => !choices[seat.id]);
  const totalWeight = seats.reduce((sum, seat) => sum + seat.weight, 0);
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
      <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-live="polite">
        {options.map((option) => (
          <div key={option.id}>
            <dt className="inline">{option.label}: </dt>
            <dd className="inline font-semibold tabular-nums">
              {isWeighted ? formatShare(weightOf(option.id), totalWeight) : weightOf(option.id)}
            </dd>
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
      <ul ref={list}>
        {seats.map((seat, index) => (
          <li key={seat.id} className="py-2">
            <fieldset
              className="flex flex-wrap items-center gap-2"
              onKeyDown={(event) => onKeyDown(event, seat.id, index)}
            >
              <legend className="contents">
                <span className="min-w-0 basis-full text-sm font-medium break-words sm:flex-1 sm:basis-0">
                  {seat.label}
                  {isWeighted && ` (${formatShare(seat.weight, totalWeight)})`}
                </span>
              </legend>
              {options.map((option) => (
                <label key={option.id} className={cn(choiceClass, 'px-3 text-sm')}>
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
