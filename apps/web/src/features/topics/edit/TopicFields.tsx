import { type TopicDto, TopicType, TopicTypeSchema, USER_ROLES } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { DateTimeField } from '@/components/ui/date-time-field';
import { SelectField, TextField, toOptions, withCurrent } from '@/components/ui/fields';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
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
    rolesAbleToInteract: topic?.rolesAbleToInteract ?? [],
    mustBeSigned: topic?.mustBeSigned ?? true,
    appreciations: topic?.appreciations ?? true,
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
      <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-3 sm:gap-4 max-sm:[&>:first-child]:col-span-2">
        <SelectField
          id="topic-type"
          label={t('topics.form.type')}
          hint={t(`topics.form.typeHint.${form.type}`)}
          value={form.type}
          disabled={topic !== undefined}
          options={toOptions(TopicTypeSchema.options, (type) => t(`topics.types.${type}`))}
          onChange={(type) => change({ type })}
        />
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

/** When it opens and closes. A live wall has a moment to start, and no answers in writing. */
export function PlannedTimes({
  form,
  change,
  opensAsPlanned,
}: FieldsProps & { opensAsPlanned: boolean }) {
  const { t } = useTranslation();
  const isLive = form.type === TopicType.LIVE;
  return (
    <div className="grid items-start gap-3 sm:grid-cols-3 sm:gap-4">
      {isLive ? (
        <DateTimeField
          id="topic-live-at"
          label={t('topics.form.shouldBeLiveAt')}
          hint={t('topics.form.shouldBeLiveAtHint')}
          value={form.shouldBeLiveAt}
          onChange={(shouldBeLiveAt) => change({ shouldBeLiveAt })}
          required={opensAsPlanned}
        />
      ) : (
        <DateTimeField
          id="topic-open-at"
          label={t('topics.form.willOpenAt')}
          hint={t('topics.form.willOpenAtHint')}
          value={form.willOpenAt}
          onChange={(willOpenAt) => change({ willOpenAt })}
        />
      )}
      <DateTimeField
        id="topic-close-at"
        label={t('topics.form.willCloseAt')}
        hint={t('topics.form.willCloseAtHint')}
        value={form.willCloseAt}
        onChange={(willCloseAt) => change({ willCloseAt })}
      />
      {!isLive && (
        <DateTimeField
          id="topic-answers-until"
          label={t('topics.form.acceptAnswersUntil')}
          hint={t('topics.form.acceptAnswersUntilHint')}
          value={form.acceptAnswersUntil}
          onChange={(acceptAnswersUntil) => change({ acceptAnswersUntil })}
        />
      )}
    </div>
  );
}

type Role = (typeof USER_ROLES)[number];

/** Who may ask and answer. Nobody chosen means everybody. */
export function RolesField({
  value,
  onChange,
}: {
  value: Role[];
  onChange: (roles: Role[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="space-y-1 pt-3">
      <legend className="pe-3 text-sm font-semibold">{t('topics.form.roles')}</legend>
      <p className="text-sm text-muted-foreground">{t('topics.form.rolesHint')}</p>
      <div className="grid gap-x-4 min-[26rem]:grid-cols-2 lg:grid-cols-3">
        {USER_ROLES.map((role) => (
          <label
            key={role}
            className="flex min-h-11 cursor-pointer items-center gap-2 text-sm sm:pointer-fine:min-h-9"
          >
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-primary"
              checked={value.includes(role)}
              onChange={(event) =>
                onChange(
                  event.target.checked ? [...value, role] : value.filter((item) => item !== role),
                )
              }
            />
            {t(`roles.${role}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
