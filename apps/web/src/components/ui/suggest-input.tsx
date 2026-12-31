import { Autocomplete } from '@base-ui/react/autocomplete';
import { type ComponentProps, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface Suggestion {
  value: string;
  /** What people read, when that is not the value itself. */
  label?: string;
}

/**
 * A field for free text that suggests what was used before. It leaves out the Popup of Base UI,
 * which hides the rest of the form from screen readers, so it fills in and closes by itself.
 */
export function SuggestInput({
  suggestions,
  value,
  defaultValue = '',
  onChange,
  onBlur,
  ...input
}: {
  suggestions: Suggestion[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
} & Omit<ComponentProps<'input'>, 'value' | 'defaultValue' | 'onChange' | 'className'>) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [typed, setTyped] = useState(defaultValue);
  const change = (next: string) => {
    setTyped(next);
    onChange?.(next);
  };
  return (
    <Autocomplete.Root
      open={isOpen}
      onOpenChange={setIsOpen}
      items={suggestions}
      itemToStringValue={(suggestion) => suggestion.value}
      // In any order, such as a name and then a section.
      filter={({ value, label = '' }, query) => {
        const text = `${label} ${value}`.toLowerCase();
        return query
          .toLowerCase()
          .split(/\s+/)
          .every((word) => text.includes(word));
      }}
      value={value ?? typed}
      onValueChange={change}
    >
      <Autocomplete.Input
        {...input}
        onBlur={(event) => {
          setIsOpen(false);
          onBlur?.(event);
        }}
        className="field-control"
      />
      {isOpen && (
        <Autocomplete.Portal>
          <Autocomplete.Positioner
            className="z-60"
            sideOffset={4}
            // The field keeps the focus, so choosing something does not count as leaving it.
            onMouseDown={(event) => event.preventDefault()}
          >
            <div className="w-(--anchor-width) max-w-(--available-width) rounded-control bg-background p-1 text-foreground shadow-lg ring-1 ring-border has-[[role=listbox]:empty]:hidden">
              <Autocomplete.List
                aria-label={t('common.suggestions')}
                className="max-h-60 overflow-auto overscroll-contain"
              >
                {(suggestion: Suggestion) => (
                  <Autocomplete.Item
                    key={suggestion.value}
                    value={suggestion}
                    onClick={() => change(suggestion.value)}
                    className="grid min-h-11 cursor-pointer items-center rounded-control px-2.5 py-1.5 text-sm wrap-anywhere data-highlighted:bg-accent-surface data-highlighted:text-accent-foreground sm:pointer-fine:min-h-9"
                  >
                    {suggestion.label ?? suggestion.value}
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </div>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      )}
    </Autocomplete.Root>
  );
}
