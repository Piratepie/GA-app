import type { UserListItem } from '@ga-app/shared';
import { Plus, X } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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
}: {
  label: string;
  placeholder: string;
  items: string[];
  onChange: (next: string[]) => void;
  minItems?: number;
  minItemsHint?: string;
  suggestions?: UserListItem[];
  normalizeLowercase?: boolean;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const inputId = useId();
  const listId = useId();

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

  const removeValue = (val: string) => {
    if (items.length <= minItems) return;
    onChange(items.filter((item) => item !== val));
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={inputId}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={inputId}
          list={suggestions.length > 0 ? listId : undefined}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addValue();
            }
          }}
          // A name that was typed but not added yet would get lost when saving.
          onBlur={addValue}
          placeholder={placeholder}
        />
        {suggestions.length > 0 && (
          <datalist id={listId}>
            {suggestions.map((u) => (
              <option key={u.id} value={u.id}>
                {u.firstName} {u.lastName} ({u.country || u.email})
              </option>
            ))}
          </datalist>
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
      <div className="flex flex-wrap gap-2">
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
        {items.length === 0 && (
          <span className="text-xs text-muted-foreground">{t('common.none')}</span>
        )}
      </div>
      {minItems > 0 && items.length <= minItems && minItemsHint && (
        <p className="text-xs text-muted-foreground">{minItemsHint}</p>
      )}
    </div>
  );
}
