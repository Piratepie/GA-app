import { type SubjectType, SubjectTypeSchema, type TopicSubjectInput } from '@ga-app/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { createRandomId } from '@/lib/randomId';

export interface SubjectDraft {
  key: string;
  type: SubjectType;
  /** ESN username of a person, or the name of a section or country. */
  identifier: string;
  email: string;
}

export function toSubjectInputs(subjects: readonly SubjectDraft[]): TopicSubjectInput[] {
  return subjects.map(({ type, identifier, email }) =>
    type === 'USER'
      ? { type, userId: identifier.trim(), name: '', email: null }
      : { type, userId: null, name: identifier.trim(), email: email.trim() || null },
  );
}

/** Who the topic is about. They get an e-mail about questions, and people can answer them. */
export function SubjectsEditor({
  value,
  onChange,
}: {
  value: SubjectDraft[];
  onChange: (subjects: SubjectDraft[]) => void;
}) {
  const { t } = useTranslation();
  const change = (key: string, patch: Partial<SubjectDraft>) =>
    onChange(value.map((subject) => (subject.key === key ? { ...subject, ...patch } : subject)));

  return (
    <fieldset className="space-y-3 rounded-lg border border-border p-4">
      <legend className="px-1 text-sm font-medium">{t('topics.form.subjects')}</legend>
      <p className="text-xs text-muted-foreground">{t('topics.form.subjectsHint')}</p>
      {value.map((subject, index) => {
        const number = index + 1;
        return (
          <div key={subject.key} className="flex flex-wrap gap-2">
            <Select
              className="w-32"
              aria-label={t('topics.form.subjectType', { number })}
              value={subject.type}
              onChange={(event) =>
                change(subject.key, { type: SubjectTypeSchema.parse(event.target.value) })
              }
            >
              {SubjectTypeSchema.options.map((type) => (
                <option key={type} value={type}>
                  {t(`topics.subjectTypes.${type}`)}
                </option>
              ))}
            </Select>
            <Input
              className="w-auto min-w-[min(10rem,100%)] flex-1"
              aria-label={t(
                subject.type === 'USER' ? 'topics.form.subjectUsername' : 'topics.form.subjectName',
                { number },
              )}
              placeholder={t(
                subject.type === 'USER'
                  ? 'topics.form.usernamePlaceholder'
                  : 'topics.form.namePlaceholder',
              )}
              value={subject.identifier}
              onChange={(event) => change(subject.key, { identifier: event.target.value })}
              autoCapitalize="none"
              spellCheck={false}
              required
            />
            {subject.type !== 'USER' && (
              <Input
                type="email"
                className="w-auto min-w-[min(10rem,100%)] flex-1"
                aria-label={t('topics.form.subjectEmail', { number })}
                placeholder={t('topics.form.emailPlaceholder')}
                value={subject.email}
                onChange={(event) => change(subject.key, { email: event.target.value })}
              />
            )}
            <Button
              variant="outline"
              size="icon"
              aria-label={t('topics.form.removeSubject', { number })}
              onClick={() => onChange(value.filter((item) => item.key !== subject.key))}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        );
      })}
      <Button
        variant="outline"
        onClick={() =>
          onChange([...value, { key: createRandomId(), type: 'USER', identifier: '', email: '' }])
        }
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('topics.form.addSubject')}
      </Button>
    </fieldset>
  );
}
