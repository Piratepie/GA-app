import type { CreateOpportunityPayload, OpportunityDto } from '@ga-app/shared';
import { Plus, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { AttachmentsEditor } from '@/components/attachments/AttachmentsEditor';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { PublishField } from '@/components/publish/PublishField';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DateTimeField } from '@/components/ui/date-time-field';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { useAuth } from '@/lib/AuthContext';
import { formatDeadline } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { parseUserIds } from '@/lib/parseUserIds';
import { createRandomId } from '@/lib/randomId';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { useOpportunity, useSaveOpportunity } from './api';

export function NewOpportunityPage() {
  return <OpportunityForm />;
}

export function EditOpportunityPage() {
  const { id = '' } = useParams();
  const { data, error } = useOpportunity(id);
  if (!data) return <PageNotLoaded error={error} />;
  return <OpportunityForm key={data.id} opportunity={data} />;
}

interface ExpectedFile {
  key: string;
  name: string;
  required: boolean;
  isPublic: boolean;
}

function OpportunityForm({ opportunity }: { opportunity?: OpportunityDto }) {
  const { t } = useTranslation();
  const { markChanged } = useUnsavedGuard();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const { config } = usePublicConfig();
  const save = useSaveOpportunity(opportunity?.id);
  const [form, setForm] = useState({
    name: opportunity?.name ?? '',
    content: opportunity?.content ?? '',
    contactEmail: opportunity?.contactEmail ?? '',
    publishedSince: opportunity?.publishedSince ?? null,
    willOpenAt: opportunity?.willOpenAt ?? null,
    willCloseAt: opportunity?.willCloseAt ?? null,
    attachments:
      opportunity?.attachments.map(({ mediaFileId, label }) => ({ mediaFileId, label })) ?? [],
  });
  const [expected, setExpected] = useState<ExpectedFile[]>(
    () =>
      opportunity?.expectedAttachments.map((file) => ({ key: createRandomId(), ...file })) ?? [],
  );
  const [managers, setManagers] = useState(
    opportunity?.additionalManagers.map((manager) => manager.id).join(', ') ?? '',
  );
  const change = (patch: Partial<typeof form>) => setForm((old) => ({ ...old, ...patch }));
  const { can } = useAuth();
  const canChooseManagers = opportunity?.canAdminister ?? true;

  const preview = (at: string | null) =>
    at &&
    t('opportunities.timePreview', {
      time: formatDeadline(at, config.timezone),
      zone: config.timezone,
    });

  const [loadedOpening] = useState(opportunity?.willOpenAt ?? null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { willOpenAt, ...rest } = form;
    const payload: CreateOpportunityPayload = {
      ...rest,
      // Left out when unchanged, so that saving an old form does not undo an opening by hand
      ...(willOpenAt === loadedOpening ? {} : { willOpenAt }),
      expectedAttachments: expected.map(({ name, required, isPublic }, sortOrder) => ({
        name,
        required,
        isPublic,
        sortOrder,
      })),
      ...(canChooseManagers ? { additionalManagersIds: parseUserIds(managers) } : {}),
    };
    try {
      const saved = await save.mutateAsync(payload);
      navigate(`/opportunities/${saved.id}`);
    } catch {
      // Shown below through `save.error`
    }
  };

  return (
    <form
      onInput={markChanged}
      className="mx-auto max-w-3xl space-y-6"
      onSubmit={(event) => void submit(event)}
    >
      <PageHeader title={t(opportunity ? 'opportunities.editTitle' : 'opportunities.new')} />
      <Card className="space-y-5 p-5">
        <Field id="opportunity-name" label={t('topics.form.name')}>
          <Input
            id="opportunity-name"
            value={form.name}
            onChange={(event) => change({ name: event.target.value })}
            required
            maxLength={200}
          />
        </Field>
        <RichTextEditor
          label={t('topics.form.content')}
          value={form.content}
          onChange={(content) => change({ content })}
        />
        <Field id="opportunity-contact" label={t('opportunities.contactEmail')}>
          <Input
            id="opportunity-contact"
            type="email"
            value={form.contactEmail}
            onChange={(event) => change({ contactEmail: event.target.value })}
          />
        </Field>
        <AttachmentsEditor
          value={form.attachments}
          onChange={(attachments) => change({ attachments })}
          hint={t('opportunities.attachmentsHint')}
        />
        <ExpectedFilesEditor value={expected} onChange={setExpected} />
      </Card>
      <Card className="space-y-5 p-5">
        <PublishField
          id="opportunity-publish"
          value={form.publishedSince}
          isPublished={opportunity?.isDraft === false}
          onChange={(publishedSince) => change({ publishedSince })}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <DateTimeField
            id="opportunity-open-at"
            label={t('opportunities.willOpenAt')}
            hint={preview(form.willOpenAt) ?? t('topics.form.willOpenAtHint')}
            hintHasZone={form.willOpenAt !== null}
            value={form.willOpenAt}
            onChange={(willOpenAt) => change({ willOpenAt })}
          />
          <DateTimeField
            id="opportunity-close-at"
            label={t('opportunities.willCloseAt')}
            hint={preview(form.willCloseAt) ?? t('topics.form.willCloseAtHint')}
            hintHasZone={form.willCloseAt !== null}
            value={form.willCloseAt}
            onChange={(willCloseAt) => change({ willCloseAt })}
          />
        </div>
        {canChooseManagers && (
          <Field
            id="opportunity-managers"
            label={t('opportunities.managers')}
            hint={t(
              can('opportunities.manage')
                ? 'opportunities.managersHint'
                : 'opportunities.ownManagersHint',
            )}
          >
            <Input
              id="opportunity-managers"
              value={managers}
              onChange={(event) => setManagers(event.target.value)}
              autoCapitalize="none"
              spellCheck={false}
            />
          </Field>
        )}
      </Card>
      {save.error && <Alert variant="error">{errorMessage(save.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Link
          to={opportunity ? `/opportunities/${opportunity.id}` : '/opportunities'}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('common.cancel')}
        </Link>
        <Button type="submit" disabled={save.isPending}>
          {t(opportunity ? 'common.save' : 'common.create')}
        </Button>
      </div>
    </form>
  );
}

function ExpectedFilesEditor({
  value,
  onChange,
}: {
  value: ExpectedFile[];
  onChange: (files: ExpectedFile[]) => void;
}) {
  const { t } = useTranslation();
  const change = (key: string, patch: Partial<ExpectedFile>) =>
    onChange(value.map((file) => (file.key === key ? { ...file, ...patch } : file)));
  return (
    <fieldset className="space-y-3 rounded-lg border border-border p-4">
      <legend className="px-1 text-sm font-medium">{t('opportunities.expectedFiles')}</legend>
      <p className="text-sm text-muted-foreground">{t('opportunities.expectedFilesHint')}</p>
      <p className="text-sm text-muted-foreground">{t('opportunities.publicHint')}</p>
      {value.map((file, index) => (
        <div key={file.key} className="flex flex-wrap items-center gap-3">
          <Input
            className="w-auto min-w-[min(10rem,100%)] flex-1"
            aria-label={t('opportunities.expectedFileName', { number: index + 1 })}
            value={file.name}
            onChange={(event) => change(file.key, { name: event.target.value })}
            required
            maxLength={100}
          />
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-5 w-5 accent-primary"
              checked={file.required}
              onChange={(event) => change(file.key, { required: event.target.checked })}
            />
            {t('opportunities.required')}
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-5 w-5 accent-primary"
              checked={file.isPublic}
              onChange={(event) => change(file.key, { isPublic: event.target.checked })}
            />
            {t('opportunities.public')}
          </label>
          <Button
            variant="outline"
            size="icon"
            aria-label={t('attachments.remove', { name: file.name })}
            onClick={() => onChange(value.filter((item) => item.key !== file.key))}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        onClick={() =>
          onChange([...value, { key: createRandomId(), name: '', required: true, isPublic: false }])
        }
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('opportunities.addExpectedFile')}
      </Button>
    </fieldset>
  );
}
