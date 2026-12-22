import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DateTimeField } from '@/components/ui/date-time-field';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';

type Mode = 'draft' | 'now' | 'date';

function initialMode(value: string | null): Mode {
  if (!value) return 'draft';
  return Date.parse(value) <= Date.now() ? 'now' : 'date';
}

/** Chooses between a draft, publishing at once and publishing later. */
export function PublishField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string | null;
  onChange: (publishedSince: string | null) => void;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>(() => initialMode(value));
  const [saved] = useState(value);

  const choose = (next: Mode) => {
    setMode(next);
    const now = new Date();
    if (next === 'draft') onChange(null);
    // Something that is already public keeps its original publication time
    if (next === 'now') onChange(initialMode(saved) === 'now' ? saved : now.toISOString());
    if (next === 'date') onChange(new Date(now.getTime() + 24 * 60 * 60_000).toISOString());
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
