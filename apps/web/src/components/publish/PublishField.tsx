import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DateTimeField } from '@/components/ui/date-time-field';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';

type Mode = 'draft' | 'now' | 'date';

/**
 * Chooses between a draft (`null`), publishing at once (`'now'`, for which the server fills in its
 * own time) and publishing later.
 */
export function PublishField({
  id,
  value,
  isPublished,
  onChange,
}: {
  id: string;
  value: string | null;
  /** Whether the server says that the saved item is already public. */
  isPublished: boolean;
  onChange: (publishedSince: string | null) => void;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>(
    value === null ? 'draft' : isPublished || value === 'now' ? 'now' : 'date',
  );
  // Both from the moment of opening: the item can be published while somebody edits it
  const [publishedAt] = useState(isPublished ? value : null);

  const choose = (next: Mode) => {
    setMode(next);
    if (next === 'draft') onChange(null);
    // Something that is already public keeps its original publication time
    if (next === 'now') onChange(publishedAt ?? 'now');
    if (next === 'date') onChange(new Date(Date.now() + 24 * 60 * 60_000).toISOString());
  };

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id={id} label={t('publish.label')} hint={t(`publish.hints.${mode}`)}>
        <Select
          id={id}
          value={mode}
          onChange={(event) => {
            const next = event.target.value;
            if (next === 'draft' || next === 'now' || next === 'date') choose(next);
          }}
        >
          <option value="draft">{t('publish.draft')}</option>
          <option value="now">{t('publish.now')}</option>
          <option value="date">{t('publish.date')}</option>
        </Select>
      </Field>
      {mode === 'date' && (
        <DateTimeField
          id={`${id}-date`}
          label={t('publish.at')}
          value={value}
          onChange={onChange}
          required
        />
      )}
    </div>
  );
}
