import { Popover } from '@base-ui/react/popover';
import { CalendarDays } from 'lucide-react';
import { type ComponentProps, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button } from './button';
import { DayGrid } from './day-grid';
import { Select } from './select';

const DEFAULT_TIME = '09:00';
const twoDigits = (value: number) => String(value).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, hour) => twoDigits(hour));
const MINUTES = Array.from({ length: 12 }, (_, step) => twoDigits(step * 5));

/**
 * A date, or a date with a time. People can type it, and the button opens a calendar. The value is
 * that of the field itself, so it works in every form.
 */
export function DateInput({
  type,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'type' | 'ref'> & { type: 'date' | 'datetime-local' }) {
  const { t } = useTranslation();
  const field = useRef<HTMLInputElement>(null);
  /** What the field had when the calendar opened, and what was chosen since. */
  const [value, setValue] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const hasTime = type === 'datetime-local';
  const [day = '', time = ''] = value.split('T');
  const [hour = '', minute = ''] = (time || DEFAULT_TIME).split(':');

  const change = (next: string) => {
    setValue(next);
    if (field.current) typeInto(field.current, next);
  };
  const chooseDay = (chosen: string) => {
    change(hasTime ? `${chosen}T${hour}:${minute}` : chosen);
    if (!hasTime) setIsOpen(false);
  };
  const chooseTime = (chosen: string) => {
    if (day) change(`${day}T${chosen}`);
  };

  return (
    <div className="relative">
      <input
        ref={field}
        type={type}
        className={cn('field-control date-control pe-11', className)}
        {...props}
      />
      <Popover.Root
        open={isOpen}
        onOpenChange={(open) => {
          if (open) setValue(field.current?.value ?? '');
          setIsOpen(open);
        }}
      >
        <Popover.Trigger
          aria-label={t('common.date.open')}
          title={t('common.date.open')}
          disabled={props.disabled}
          className="absolute inset-y-0 end-0 grid w-11 cursor-pointer place-items-center rounded-control text-muted-foreground hover:text-foreground disabled:cursor-default disabled:opacity-50"
        >
          <CalendarDays className="size-4" aria-hidden="true" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner className="z-60" sideOffset={4} align="end">
            <Popover.Popup
              aria-label={t('common.date.open')}
              className="w-76 max-w-[calc(100vw-1rem)] space-y-3 rounded-control bg-background p-3 text-foreground shadow-lg ring-1 ring-border"
            >
              <DayGrid
                value={day}
                min={String(props.min ?? '').slice(0, 10)}
                max={String(props.max ?? '').slice(0, 10)}
                onChoose={chooseDay}
              />
              {hasTime && (
                <div className="flex items-center gap-2 border-t border-border pt-3">
                  <Select
                    aria-label={t('common.date.hour')}
                    value={hour}
                    disabled={!day}
                    onChange={(event) => chooseTime(`${event.target.value}:${minute}`)}
                  >
                    {HOURS.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </Select>
                  <span aria-hidden="true">:</span>
                  <Select
                    aria-label={t('common.date.minute')}
                    value={minute}
                    disabled={!day}
                    onChange={(event) => chooseTime(`${hour}:${event.target.value}`)}
                  >
                    {/* Somebody can type a minute that is not in the list. */}
                    {(MINUTES.includes(minute) ? MINUTES : [minute, ...MINUTES]).map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </Select>
                </div>
              )}
              <div className="flex justify-between gap-2">
                {props.required ? (
                  <span />
                ) : (
                  <Button variant="ghost" disabled={!day} onClick={() => change('')}>
                    {t('common.date.clear')}
                  </Button>
                )}
                <Popover.Close render={<Button variant="outline" />}>
                  {t('common.date.done')}
                </Popover.Close>
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

/** Changes a field as if somebody typed, so that React and the form around it notice. */
function typeInto(field: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}
