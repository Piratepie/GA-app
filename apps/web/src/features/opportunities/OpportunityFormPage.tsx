import type { CreateOpportunityPayload, OpportunityDto } from '@ga-app/shared';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { AttachmentsEditor } from '@/components/attachments/AttachmentsEditor';
import { FormPage } from '@/components/layout/FormPage';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { PublishField } from '@/components/publish/PublishField';
import { Button } from '@/components/ui/button';
import { DateTimeField } from '@/components/ui/date-time-field';
import { TextField } from '@/components/ui/fields';
import { Input } from '@/components/ui/input';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { useAuth } from '@/lib/AuthContext';
import { formatDeadline } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { parseUserIds } from '@/lib/parseUserIds';
import { createRandomId } from '@/lib/randomId';
import { useDraft } from '@/lib/useDraft';
import { useOpportunity, useSaveOpportunity } from './queries';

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

function formOf(opportunity: OpportunityDto | undefined) {
  return {
    name: opportunity?.name ?? '',
    content: opportunity?.content ?? '',
    contactEmail: opportunity?.contactEmail ?? '',
    publishedSince: opportunity?.publishedSince ?? null,
    willOpenAt: opportunity?.willOpenAt ?? null,
    willCloseAt: opportunity?.willCloseAt ?? null,
    attachments:
      opportunity?.attachments.map(({ mediaFileId, label }) => ({ mediaFileId, label })) ?? [],
  };
}
type OpportunityValues = ReturnType<typeof formOf>;

interface FieldsProps {
  form: OpportunityValues;
  change: (patch: Partial<OpportunityValues>) => void;
}

function OpportunityForm({ opportunity }: { opportunity?: OpportunityDto }) {
  const { t } = useTranslation();
  const saveOpportunity = useSaveOpportunity(opportunity?.id);
  const [form, change] = useDraft(() => formOf(opportunity));
  const [expected, setExpected] = useState<ExpectedFile[]>(
    () =>
      opportunity?.expectedAttachments.map((file) => ({ key: createRandomId(), ...file })) ?? [],
  );
  const [managers, setManagers] = useState(
    opportunity?.additionalManagers.map((manager) => manager.id).join(', ') ?? '',
  );
  const { can } = useAuth();
  const canChooseManagers = opportunity?.canAdminister ?? true;

  const [loadedOpening] = useState(opportunity?.willOpenAt ?? null);

  const save = async () => {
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
    return `/opportunities/${(await saveOpportunity.mutateAsync(payload)).id}`;
  };

  return (
    <FormPage
      title={t(opportunity ? 'opportunities.editTitle' : 'opportunities.new')}
      back={
        opportunity
          ? { to: `/opportunities/${opportunity.id}`, label: opportunity.name }
          : { to: '/opportunities', label: t('opportunities.back') }
      }
      submitLabel={t(opportunity ? 'common.save' : 'common.create')}
      onSave={save}
      sections={[
        {
          id: 'content',
          label: t('common.formTabs.content'),
          content: <ContentFields form={form} change={change} />,
        },
        {
          id: 'publishing',
          label: t('common.formTabs.publishing'),
          content: (
            <>
              <PublishField
                id="opportunity-publish"
                value={form.publishedSince}
                isPublished={opportunity?.isDraft === false}
                onChange={(publishedSince) => change({ publishedSince })}
              />
              <OpeningTimes form={form} change={change} />
              {canChooseManagers && (
                <TextField
                  id="opportunity-managers"
                  label={t('opportunities.managers')}
                  hint={t(
                    can('opportunities.manage')
                      ? 'opportunities.managersHint'
                      : 'opportunities.ownManagersHint',
                  )}
                  value={managers}
                  onChange={setManagers}
                  autoCapitalize="none"
                  spellCheck={false}
                />
              )}
            </>
          ),
        },
        {
          id: 'documents',
          label: t('common.formTabs.documents'),
          content: (
            <>
              <AttachmentsEditor
                value={form.attachments}
                onChange={(attachments) => change({ attachments })}
                hint={t('opportunities.attachmentsHint')}
              />
              <ExpectedFilesEditor value={expected} onChange={setExpected} />
            </>
          ),
        },
      ]}
    />
  );
}

/** With the moment in words, because the time zone of the browser can be another one. */
function OpeningTimes({ form, change }: FieldsProps) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const preview = (at: string | null) =>
    at &&
    t('opportunities.timePreview', {
      time: formatDeadline(at, config.timezone),
      zone: config.timezone,
    });
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2 sm:gap-4">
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
    <fieldset className="space-y-3 pt-3">
      <legend className="pe-3 text-sm font-semibold">{t('opportunities.expectedFiles')}</legend>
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

function ContentFields({ form, change }: FieldsProps) {
  const { t } = useTranslation();
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] sm:gap-4">
        <TextField
          id="opportunity-name"
          label={t('topics.form.name')}
          value={form.name}
          onChange={(value) => change({ name: value })}
          required
          maxLength={200}
        />
        <TextField
          id="opportunity-contact"
          label={t('opportunities.contactEmail')}
          type="email"
          value={form.contactEmail}
          onChange={(value) => change({ contactEmail: value })}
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
