import {
  type CreateTopicPayload,
  type TopicDto,
  type TopicType,
  TopicTypeSchema,
  USER_ROLES,
} from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { AttachmentsEditor } from '@/components/attachments/AttachmentsEditor';
import { PublishField } from '@/components/publish/PublishField';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DateTimeField } from '@/components/ui/date-time-field';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useCategoryOptions } from '@/lib/useCategoryOptions';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { useSaveTopic, useTopic } from '../api';
import { type SubjectDraft, SubjectsEditor, toSubjectInputs } from './SubjectsEditor';

export function NewTopicPage() {
  return <TopicForm />;
}

export function EditTopicPage() {
  const { id = '' } = useParams();
  const errorMessage = useErrorMessage();
  const { data, error } = useTopic(id);
  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-64 w-full" />;
  return <TopicForm key={data.id} topic={data} />;
}

function toFormState(topic: TopicDto | undefined) {
  return {
    type: topic?.type ?? ('STANDARD' as TopicType),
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

function TopicForm({ topic }: { topic?: TopicDto }) {
  const { t } = useTranslation();
  const { markChanged } = useUnsavedGuard();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const categories = useCategoryOptions();
  const events = useEventOptions();
  const save = useSaveTopic(topic?.id);
  const [form, setForm] = useState(() => toFormState(topic));
  const [subjects, setSubjects] = useState<SubjectDraft[]>(() =>
    (topic?.subjects ?? []).map((subject, index) => ({
      key: `saved-${index}`,
      type: subject.type,
      identifier: subject.userId ?? subject.name,
      email: subject.type === 'USER' ? '' : (subject.email ?? ''),
    })),
  );
  const change = (patch: Partial<typeof form>) => setForm((old) => ({ ...old, ...patch }));
  const isLive = form.type === 'LIVE';
  const [opensAsPlanned, setOpensAsPlanned] = useState(Boolean(isLive && topic?.willOpenAt));

  const [loadedOpening] = useState(topic?.willOpenAt ?? null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { willOpenAt: chosenOpening, ...rest } = form;
    const willOpenAt = isLive ? (opensAsPlanned ? form.shouldBeLiveAt : null) : chosenOpening;
    const payload: CreateTopicPayload = {
      ...rest,
      // Left out when unchanged, so that saving an old form does not undo an opening by hand
      ...(willOpenAt === loadedOpening ? {} : { willOpenAt }),
      appreciations: isLive && form.appreciations,
      acceptAnswersUntil: isLive ? null : form.acceptAnswersUntil,
      shouldBeLiveAt: isLive ? form.shouldBeLiveAt : null,
      subjects: isLive ? [] : toSubjectInputs(subjects),
    };
    try {
      const saved = await save.mutateAsync(payload);
      navigate(`/topics/${saved.id}/${saved.type === 'LIVE' ? 'live' : 'standard'}`);
    } catch {
      // Shown below through `save.error`
    }
  };

  /** An archived category or event is not in the list any more, but stays selectable here. */
  const options = (
    list: ReadonlyArray<{ id: string; name: string }>,
    currentId: string | undefined,
    currentName: string | undefined,
  ) =>
    currentId && currentName && !list.some((item) => item.id === currentId)
      ? [...list, { id: currentId, name: currentName }]
      : list;

  return (
    <form
      onInput={markChanged}
      className="mx-auto max-w-3xl space-y-6"
      onSubmit={(event) => void submit(event)}
    >
      <h1 className="text-2xl font-bold tracking-tight">
        {t(topic ? 'topics.form.editTitle' : 'topics.new')}
      </h1>
      <Card className="space-y-5 p-5">
        <Field
          id="topic-type"
          label={t('topics.form.type')}
          hint={t(`topics.form.typeHint.${form.type}`)}
        >
          <Select
            id="topic-type"
            value={form.type}
            disabled={topic !== undefined}
            onChange={(event) => change({ type: TopicTypeSchema.parse(event.target.value) })}
          >
            {TopicTypeSchema.options.map((type) => (
              <option key={type} value={type}>
                {t(`topics.types.${type}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="topic-name" label={t('topics.form.name')}>
          <Input
            id="topic-name"
            value={form.name}
            onChange={(event) => change({ name: event.target.value })}
            required
            maxLength={200}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="topic-category" label={t('topics.filters.category')}>
            <Select
              id="topic-category"
              value={form.categoryId}
              required
              onChange={(event) => change({ categoryId: event.target.value })}
            >
              <option value="">{t('common.choose')}</option>
              {options(categories, topic?.categoryId, topic?.category.name).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="topic-event" label={t('topics.filters.event')}>
            <Select
              id="topic-event"
              value={form.eventId}
              required
              onChange={(event) => change({ eventId: event.target.value })}
            >
              <option value="">{t('common.choose')}</option>
              {options(events, topic?.eventId, topic?.event.name).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <RichTextEditor
          label={t('topics.form.content')}
          value={form.content}
          onChange={(content) => change({ content })}
        />
        {!isLive && <SubjectsEditor value={subjects} onChange={setSubjects} />}
        <AttachmentsEditor
          value={form.attachments}
          onChange={(attachments) => change({ attachments })}
        />
      </Card>

      <Card className="space-y-5 p-5">
        <PublishField
          id="topic-publish"
          value={form.publishedSince}
          isPublished={topic?.isDraft === false}
          onChange={(publishedSince) => change({ publishedSince })}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          {isLive && (
            <DateTimeField
              id="topic-live-at"
              label={t('topics.form.shouldBeLiveAt')}
              hint={t('topics.form.shouldBeLiveAtHint')}
              value={form.shouldBeLiveAt}
              onChange={(shouldBeLiveAt) => change({ shouldBeLiveAt })}
              required={opensAsPlanned}
            />
          )}
          {!isLive && (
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
        {isLive && (
          <div className="space-y-1">
            <FormSwitch
              id="topic-opens-as-planned"
              label={t('topics.form.opensAsPlanned')}
              checked={opensAsPlanned}
              onChange={setOpensAsPlanned}
            />
            <FormSwitch
              id="topic-signed"
              label={t('topics.form.mustBeSigned')}
              checked={form.mustBeSigned}
              onChange={(mustBeSigned) => change({ mustBeSigned })}
            />
            <FormSwitch
              id="topic-appreciations"
              label={t('topics.form.appreciations')}
              checked={form.appreciations}
              onChange={(appreciations) => change({ appreciations })}
            />
          </div>
        )}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t('topics.form.roles')}</legend>
          <p className="text-xs text-muted-foreground">{t('topics.form.rolesHint')}</p>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {USER_ROLES.map((role) => (
              <label key={role} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-primary"
                  checked={form.rolesAbleToInteract.includes(role)}
                  onChange={(event) =>
                    change({
                      rolesAbleToInteract: event.target.checked
                        ? [...form.rolesAbleToInteract, role]
                        : form.rolesAbleToInteract.filter((item) => item !== role),
                    })
                  }
                />
                {t(`roles.${role}`)}
              </label>
            ))}
          </div>
        </fieldset>
      </Card>

      {save.error && <Alert variant="error">{errorMessage(save.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Link
          to={topic ? `/topics/${topic.id}` : '/topics'}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('common.cancel')}
        </Link>
        <Button type="submit" disabled={save.isPending}>
          {t(topic ? 'common.save' : 'common.create')}
        </Button>
      </div>
    </form>
  );
}

function FormSwitch({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex min-h-11 items-center gap-3">
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
      <Label htmlFor={id}>{label}</Label>
    </div>
  );
}
