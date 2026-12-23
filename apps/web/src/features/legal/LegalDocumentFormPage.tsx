import type { LegalDocumentDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/lib/AuthContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { useLegalDocument, useSaveLegalDocument } from './api';

export function NewLegalDocumentPage() {
  return <LegalDocumentForm />;
}

export function EditLegalDocumentPage() {
  const { id = '' } = useParams();
  const errorMessage = useErrorMessage();
  const { data, error } = useLegalDocument(id);
  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-64 w-full" />;
  return <LegalDocumentForm key={data.id} document={data} />;
}

function LegalDocumentForm({ document }: { document?: LegalDocumentDto }) {
  const { t } = useTranslation();
  const { isAdmin } = useAuth();
  const { markChanged } = useUnsavedGuard();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const save = useSaveLegalDocument(document?.id);
  const [isElsewhere, setIsElsewhere] = useState(Boolean(document?.url));
  const [form, setForm] = useState(() => ({
    title: document?.title ?? '',
    content: document?.content ?? '',
    url: document?.url ?? '',
    isPublished: document?.isPublished ?? false,
  }));
  const change = (patch: Partial<typeof form>) => {
    markChanged();
    setForm((old) => ({ ...old, ...patch }));
  };

  if (!isAdmin) return <Alert variant="error">{t('errors.FORBIDDEN')}</Alert>;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(
      {
        ...form,
        content: isElsewhere ? '' : form.content,
        url: isElsewhere ? form.url : null,
      },
      { onSuccess: () => navigate('/legal') },
    );
  };

  return (
    <form className="mx-auto max-w-3xl space-y-6" onSubmit={submit}>
      <h1 className="text-2xl font-bold tracking-tight">
        {t(document ? 'legal.edit' : 'legal.new')}
      </h1>
      <Card className="space-y-5 p-5">
        <Field id="legal-title" label={t('dashboard.name')}>
          <Input
            id="legal-title"
            value={form.title}
            onChange={(event) => change({ title: event.target.value })}
            required
            maxLength={200}
          />
        </Field>
        <Field id="legal-place" label={t('legal.place')}>
          <Select
            id="legal-place"
            value={isElsewhere ? 'elsewhere' : 'here'}
            onChange={(event) => {
              markChanged();
              setIsElsewhere(event.target.value === 'elsewhere');
            }}
          >
            <option value="here">{t('legal.here')}</option>
            <option value="elsewhere">{t('legal.elsewhere')}</option>
          </Select>
        </Field>
        {isElsewhere ? (
          <Field id="legal-url" label={t('dashboard.links.url')} hint={t('legal.urlHint')}>
            <Input
              id="legal-url"
              type="url"
              pattern="https?://.+"
              placeholder="https://"
              value={form.url}
              onChange={(event) => change({ url: event.target.value })}
              required
            />
          </Field>
        ) : (
          <RichTextEditor
            label={t('legal.content')}
            value={form.content}
            onChange={(content) => change({ content })}
          />
        )}
        <div className="space-y-1.5">
          <div className="flex min-h-11 items-center gap-2">
            <Switch
              id="legal-published"
              checked={form.isPublished}
              onCheckedChange={(isPublished) => change({ isPublished })}
              aria-label={t('legal.published')}
            />
            <Label htmlFor="legal-published">{t('legal.published')}</Label>
          </div>
          <p className="text-xs text-muted-foreground">{t('legal.publishedHint')}</p>
        </div>
      </Card>
      {save.error && <Alert variant="error">{errorMessage(save.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Link to="/legal" className={buttonVariants({ variant: 'outline' })}>
          {t('common.cancel')}
        </Link>
        <Button type="submit" disabled={save.isPending}>
          {t(document ? 'common.save' : 'common.create')}
        </Button>
      </div>
    </form>
  );
}
