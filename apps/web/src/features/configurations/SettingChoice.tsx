import { Combobox } from '@base-ui/react/combobox';
import { Select } from '@base-ui/react/select';
import { Check, ChevronsUpDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const popup =
  'w-[var(--anchor-width)] max-w-[var(--available-width)] rounded-control bg-background p-1 text-foreground ring-1 ring-border shadow-lg';
const list =
  'max-h-[min(15rem,calc(var(--available-height)-0.5rem))] overflow-auto overscroll-contain';
const item =
  'grid min-h-11 cursor-default grid-cols-[1fr_auto] items-center gap-2 rounded-control px-2.5 py-1.5 text-sm wrap-anywhere outline-none data-highlighted:bg-accent-surface data-highlighted:text-accent-foreground sm:pointer-fine:min-h-9';

export function SettingChoice<T extends string>({
  id,
  value,
  options,
  onChange,
  required,
  placeholder,
}: {
  id: string;
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <Select.Root
      items={options}
      value={value}
      required={required}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
    >
      <Select.Trigger
        id={id}
        className="field-control flex items-center justify-between gap-2 text-start hover:bg-surface data-popup-open:bg-surface"
      >
        <Select.Value placeholder={placeholder} className="min-w-0 wrap-anywhere" />
        <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner className="z-50" alignItemWithTrigger={false} sideOffset={4}>
          <Select.Popup className={popup}>
            <Select.List className={list}>
              {options.map((option) => (
                <Select.Item key={option.value} value={option.value} className={item}>
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator>
                    <Check className="size-4" aria-hidden="true" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

export function SearchableSettingChoice({
  id,
  value,
  options,
  onChange,
}: {
  id: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Combobox.Root
      items={options}
      value={value}
      autoHighlight
      onValueChange={(next) => {
        if (next) onChange(next);
      }}
    >
      <Combobox.InputGroup className="relative">
        <Combobox.Input id={id} className="field-control pe-11" />
        <Combobox.Trigger
          aria-label={t('configurations.showOptions')}
          className="absolute inset-y-0 end-0 grid w-11 place-items-center rounded-control text-muted-foreground hover:text-foreground"
        >
          <ChevronsUpDown aria-hidden="true" className="size-4" />
        </Combobox.Trigger>
      </Combobox.InputGroup>
      <Combobox.Portal>
        <Combobox.Positioner className="z-50" sideOffset={4}>
          <Combobox.Popup className={popup}>
            <Combobox.Empty className="p-2.5 text-sm text-muted-foreground empty:hidden">
              {t('common.noResults')}
            </Combobox.Empty>
            <Combobox.List className={list}>
              {(option: string) => (
                <Combobox.Item key={option} value={option} className={item}>
                  <span>{option}</span>
                  <Combobox.ItemIndicator>
                    <Check className="size-4" aria-hidden="true" />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
