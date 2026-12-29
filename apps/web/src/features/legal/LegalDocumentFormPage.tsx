import type { LegalDocumentDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { FormPage } from '@/components/layout/FormPage';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { Alert } from '@/components/ui/alert';
import { SelectField, SwitchField, TextField, toOptions } from '@/components/ui/fields';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { useAuth } from '@/lib/AuthContext';
import { useDraft } from '@/lib/useDraft';
import { useLegalDocument, useSaveLegalDocument } from './queries';

const PLACES = ['here', 'elsewhere'] as const;

export function NewLegalDocumentPage() {
  return <LegalDocumentForm />;
}

export function EditLegalDocumentPage() {
  const { id = '' } = useParams();
  const { data, error } = useLegalDocument(id);
  if (!data) return <PageNotLoaded error={error} />;
  return <LegalDocumentForm key={data.id} document={data} />;
}

function LegalDocumentForm({ document }: { document?: LegalDocumentDto }) {
  const { t } = useTranslation();
  const { isAdmin } = useAuth();
  const saveDocument = useSaveLegalDocument(document?.id);
  const [isElsewhere, setIsElsewhere] = useState(Boolean(document?.url));
  const [form, change] = useDraft(() => ({
    title: document?.title ?? '',
    content: document?.content ?? '',
    url: document?.url ?? '',
    isPublished: document?.isPublished ?? false,
  }));

  if (!isAdmin) return <Alert variant="error">{t('errors.FORBIDDEN')}</Alert>;

  const save = async () => {
    await saveDocument.mutateAsync({
      ...form,
      content: isElsewhere ? '' : form.content,
      url: isElsewhere ? form.url : null,
    });
    return '/legal';
  };

  return (
    <FormPage
      title={t(document ? 'legal.edit' : 'legal.new')}
      back={{ to: '/legal', label: t('legal.back') }}
      submitLabel={t(document ? 'common.save' : 'common.create')}
      onSave={save}
      sections={[
        {
          id: 'document',
          label: t('legal.title'),
          content: (
            <>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] sm:gap-4">
                <TextField
                  id="legal-title"
                  label={t('dashboard.name')}
                  value={form.title}
                  onChange={(value) => change({ title: value })}
                  required
                  maxLength={200}
                />
                <SelectField
                  id="legal-place"
                  label={t('legal.place')}
                  value={isElsewhere ? 'elsewhere' : 'here'}
                  options={toOptions(PLACES, (place) => t(`legal.${place}`))}
                  onChange={(place) => setIsElsewhere(place === 'elsewhere')}
                />
              </div>
              {isElsewhere ? (
                <TextField
                  id="legal-url"
                  label={t('dashboard.links.url')}
                  hint={t('legal.urlHint')}
                  type="url"
                  pattern="https?://.+"
                  placeholder="https://"
                  value={form.url}
                  onChange={(value) => change({ url: value })}
                  required
                />
              ) : (
                <RichTextEditor
                  label={t('legal.content')}
                  value={form.content}
                  onChange={(content) => change({ content })}
                />
              )}
              <SwitchField
                id="legal-published"
                label={t('legal.published')}
                hint={t('legal.publishedHint')}
                checked={form.isPublished}
                onCheckedChange={(isPublished) => change({ isPublished })}
              />
            </>
          ),
        },
      ]}
    />
  );
}
