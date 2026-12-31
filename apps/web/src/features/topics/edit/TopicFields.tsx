import { type TopicDto, TopicType, TopicTypeSchema } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { choiceClass } from '@/components/ui/choice';
import { DateTimeField } from '@/components/ui/date-time-field';
import { SelectField, TextField, withCurrent } from '@/components/ui/fields';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { cn } from '@/lib/cn';
import { useCategoryOptions } from '@/lib/useCategoryOptions';
import { useEventOptions } from '@/lib/useEventOptions';

export function toFormState(topic: TopicDto | undefined) {
  return {
    type: topic?.type ?? TopicType.STANDARD,
    name: topic?.name ?? '',
    content: topic?.content ?? '',
    categoryId: topic?.categoryId ?? '',
    eventId: topic?.eventId ?? '',
    publishedSince: topic?.publishedSince ?? null,
    willOpenAt: topic?.willOpenAt ?? null,
    willCloseAt: topic?.willCloseAt ?? null,
    acceptAnswersUntil: topic?.acceptAnswersUntil ?? null,
    shouldBeLiveAt: topic?.shouldBeLiveAt ?? null,
    mustBeSigned: topic?.mustBeSigned ?? true,
    appreciations: topic?.appreciations ?? true,
    /** Whether it stays closed until somebody opens it. */
    opensByHand: topic?.isClosed ?? false,
    attachments: topic?.attachments.map(({ mediaFileId, label }) => ({ mediaFileId, label })) ?? [],
  };
}

export type TopicValues = ReturnType<typeof toFormState>;

interface FieldsProps {
  form: TopicValues;
  change: (patch: Partial<TopicValues>) => void;
}

export function ContentFields({
  form,
  change,
  topic,
}: FieldsProps & { topic: TopicDto | undefined }) {
  const { t } = useTranslation();
  const categories = useCategoryOptions();
  const events = useEventOptions();
  const choose = { id: '', name: t('common.choose') };
  return (
    <>
      <TextField
        id="topic-name"
        label={t('topics.form.name')}
        value={form.name}
        onChange={(value) => change({ name: value })}
        required
        maxLength={200}
      />
      <TypeField
        value={form.type}
        isFixed={topic !== undefined}
        // The questions of a live topic mostly start when the chair says so.
        onChange={(type) => change({ type, opensByHand: type === TopicType.LIVE })}
      />
      <div className="grid items-start gap-3 sm:grid-cols-2 sm:gap-4">
        <SelectField
          id="topic-category"
          label={t('topics.filters.category')}
          value={form.categoryId}
          required
          options={[choose, ...withCurrent(categories, topic?.categoryId, topic?.category.name)]}
          onChange={(categoryId) => change({ categoryId })}
        />
        <SelectField
          id="topic-event"
          label={t('topics.filters.event')}
          value={form.eventId}
          required
          options={[choose, ...withCurrent(events, topic?.eventId, topic?.event.name)]}
          onChange={(eventId) => change({ eventId })}
        />
      </div>
      <RichTextEditor
        label={t('topics.form.content')}
        value={form.content}
        onChange={(content) => change({ content })}
      />
    </>
  );
}

/** The kind of topic, with what each is for. It cannot change once the topic is there. */
function TypeField({
  value,
  isFixed,
  onChange,
}: {
  value: TopicType;
  isFixed: boolean;
  onChange: (type: TopicType) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset disabled={isFixed} className="space-y-1.5">
      <legend className="text-sm font-semibold">{t('topics.form.type')}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {TopicTypeSchema.options
          .filter((type) => !isFixed || type === value)
          .map((type) => (
            <label key={type} className={cn(choiceClass, 'items-start')}>
              <input
                type="radio"
                name="topic-type"
                className="mt-0.5"
                aria-describedby={`topic-type-${type}`}
                aria-label={t(`topics.types.${type}`)}
                checked={type === value}
                onChange={() => onChange(type)}
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{t(`topics.types.${type}`)}</span>
                <span
                  id={`topic-type-${type}`}
                  className="block text-sm font-normal text-muted-foreground"
                >
                  {t(`topics.form.typeHint.${type}`)}
                </span>
              </span>
            </label>
          ))}
      </div>
    </fieldset>
  );
}

/** When it is discussed, and between which moments people can ask and answer. */
export function PlannedTimes({ form, change }: FieldsProps) {
  const { t } = useTranslation();
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2 sm:gap-4">
      <DateTimeField
        id="topic-live-at"
        label={t('topics.form.shouldBeLiveAt')}
        hint={t('topics.form.shouldBeLiveAtHint')}
        value={form.shouldBeLiveAt}
        onChange={(shouldBeLiveAt) => change({ shouldBeLiveAt })}
      />
      <DateTimeField
        id="topic-open-at"
        label={t('topics.form.willOpenAt')}
        hint={t('topics.form.willOpenAtHint')}
        value={form.willOpenAt}
        onChange={(willOpenAt) => change({ willOpenAt })}
      />
      <DateTimeField
        id="topic-close-at"
        label={t('topics.form.willCloseAt')}
        hint={t('topics.form.willCloseAtHint')}
        value={form.willCloseAt}
        onChange={(willCloseAt) => change({ willCloseAt })}
      />
      <DateTimeField
        id="topic-answers-until"
        label={t('topics.form.acceptAnswersUntil')}
        hint={t('topics.form.acceptAnswersUntilHint')}
        value={form.acceptAnswersUntil}
        onChange={(acceptAnswersUntil) => change({ acceptAnswersUntil })}
      />
    </div>
  );
}
