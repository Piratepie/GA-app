import type { UserListItem } from '@ga-app/shared';
import { Plus, X } from 'lucide-react';
import { type KeyboardEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SuggestInput } from '@/components/ui/suggest-input';

/** A list of names: type one to add it, press the cross to take it away. */
export function ChipListEditor({
  label,
  placeholder,
  items,
  onChange,
  minItems = 0,
  minItemsHint,
  suggestions = [],
  normalizeLowercase = false,
  removeOnly = false,
}: {
  label: string;
  placeholder?: string;
  items: string[];
  onChange: (next: string[]) => void;
  minItems?: number;
  minItemsHint?: string;
  suggestions?: UserListItem[];
  normalizeLowercase?: boolean;
  removeOnly?: boolean;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const inputId = useId();

  const addValue = () => {
    const cleaned = normalizeLowercase ? draft.trim().toLowerCase() : draft.trim();
    if (!cleaned) return;
    if (items.some((existing) => existing.toLowerCase() === cleaned.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...items, cleaned]);
    setDraft('');
  };

  const addOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.currentTarget.hasAttribute('aria-activedescendant')) return;
    event.preventDefault();
    addValue();
  };

  const removeValue = (val: string) => {
    if (items.length <= minItems) return;
    onChange(items.filter((item) => item !== val));
  };

  return (
    <div className="space-y-2">
      {removeOnly ? (
        <p className="text-sm font-semibold">{label}</p>
      ) : (
        <Label htmlFor={inputId}>{label}</Label>
      )}
      {!removeOnly && (
        <div className="flex gap-2">
          {suggestions.length ? (
            <SuggestInput
              id={inputId}
              suggestions={suggestions.map((user) => ({
                value: user.id,
                label: `${user.firstName} ${user.lastName} (${user.country || user.email})`,
              }))}
              value={draft}
              onChange={setDraft}
              onBlur={addValue}
              onKeyDown={addOnEnter}
              placeholder={placeholder}
            />
          ) : (
            <Input
              id={inputId}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={addValue}
              onKeyDown={addOnEnter}
              placeholder={placeholder}
            />
          )}
          <Button
            variant="outline"
            onClick={addValue}
            aria-label={t('common.addTo', { list: label })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('common.add')}
          </Button>
        </div>
      )}
      {(items.length > 0 || !removeOnly) && (
        // Leaving the field adds what was typed. With the space already there, the button that
        // somebody is pressing at that moment stays in its place.
        <div className="flex min-h-8 flex-wrap items-center gap-2">
          {items.map((item) => {
            const canRemove = items.length > minItems;
            return (
              <Badge key={item} variant="secondary" className="gap-1.5 py-1 pr-1.5 pl-3 text-xs">
                <span>{item}</span>
                <button
                  type="button"
                  disabled={!canRemove}
                  aria-disabled={!canRemove}
                  aria-label={t('common.removeFrom', { item, list: label })}
                  onClick={() => removeValue(item)}
                  className="-my-0.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-current/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </Badge>
            );
          })}
        </div>
      )}
      {minItems > 0 && items.length <= minItems && minItemsHint && (
        <p className="text-xs text-muted-foreground">{minItemsHint}</p>
      )}
    </div>
  );
}
