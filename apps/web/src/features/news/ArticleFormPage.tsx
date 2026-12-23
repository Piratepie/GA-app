import type { CommunicationDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { EventField, NotifyField } from '@/components/publish/fields';
import { PublishField } from '@/components/publish/PublishField';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { ImageField } from '@/components/ui/image-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/AuthContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { useArticle, useSaveArticle } from './api';

export function NewArticlePage() {
  return <ArticleForm />;
}

export function EditArticlePage() {
  const { id = '' } = useParams();
  const errorMessage = useErrorMessage();
  const { data, error } = useArticle(id);
  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-64 w-full" />;
  return <ArticleForm key={data.id} article={data} />;
}

function ArticleForm({ article }: { article?: CommunicationDto }) {
  const { t } = useTranslation();
  const { markChanged } = useUnsavedGuard();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const { user, can } = useAuth();
  const save = useSaveArticle(article?.id);
  const [form, setForm] = useState(() => ({
    name: article?.name ?? '',
    brief: article?.brief ?? '',
    content: article?.content ?? '',
    authorName: article ? article.authorName : `${user?.firstName} ${user?.lastName}`,
    isPinned: article?.isPinned ?? false,
    /** Null is a draft. */
    publishedSince: article?.isDraft ? null : (article?.date ?? new Date().toISOString()),
    imageMediaId: article?.imageMediaId ?? null,
    eventId: article?.eventId ?? null,
    notifyScheduledAt: article?.notifyScheduledAt ?? null,
  }));
  const change = (patch: Partial<typeof form>) => setForm((old) => ({ ...old, ...patch }));

  if (!can('news.manage')) return <Alert variant="error">{t('errors.FORBIDDEN')}</Alert>;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const { publishedSince, ...fields } = form;
    const now = new Date().toISOString();
    const isNew = !article || article.isDraft;
    // What appears now has the moment of saving as its date, not the moment the form was opened
    const date = publishedSince && !(isNew && publishedSince < now) ? publishedSince : now;
    save.mutate(
      { ...fields, isDraft: publishedSince === null, date },
      { onSuccess: ({ id }) => navigate(`/news/${id}`) },
    );
  };

  return (
    <form onInput={markChanged} className="mx-auto max-w-3xl space-y-6" onSubmit={submit}>
      <h1 className="text-2xl font-bold tracking-tight">{t(article ? 'news.edit' : 'news.new')}</h1>
      <Card className="space-y-5 p-5">
        <Field id="article-name" label={t('news.name')}>
          <Input
            id="article-name"
            value={form.name}
            onChange={(event) => change({ name: event.target.value })}
            required
            maxLength={200}
          />
        </Field>
        <Field id="article-brief" label={t('news.brief')} hint={t('news.briefHint')}>
          <Textarea
            id="article-brief"
            value={form.brief}
            onChange={(event) => change({ brief: event.target.value })}
            maxLength={500}
          />
        </Field>
        <RichTextEditor
          label={t('news.content')}
          value={form.content}
          onChange={(content) => change({ content })}
        />
        <ImageField
          id="article-image"
          label={t('news.image')}
          value={form.imageMediaId}
          onChange={(imageMediaId) => change({ imageMediaId })}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="article-author" label={t('news.author')} hint={t('news.authorHint')}>
            <Input
              id="article-author"
              value={form.authorName}
              onChange={(event) => change({ authorName: event.target.value })}
              maxLength={140}
            />
          </Field>
          <EventField
            id="article-event"
            value={form.eventId}
            current={article}
            onChange={(eventId) => change({ eventId })}
          />
        </div>
        <PublishField
          id="article-publish"
          value={form.publishedSince}
          onChange={(publishedSince) => change({ publishedSince })}
        />
        <div className="flex min-h-11 items-center gap-3">
          <Switch
            id="article-pinned"
            checked={form.isPinned}
            onCheckedChange={(isPinned) => change({ isPinned })}
            aria-label={t('news.pin')}
          />
          <Label htmlFor="article-pinned">{t('news.pin')}</Label>
        </div>
        <NotifyField
          id="article-notify"
          value={form.notifyScheduledAt}
          notifiedAt={article?.notifiedAt ?? null}
          onChange={(notifyScheduledAt) => change({ notifyScheduledAt })}
        />
      </Card>
      {save.error && <Alert variant="error">{errorMessage(save.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Link
          to={article ? `/news/${article.id}` : '/news'}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('common.cancel')}
        </Link>
        <Button type="submit" disabled={save.isPending}>
          {t(article ? 'common.save' : 'common.create')}
        </Button>
      </div>
    </form>
  );
}
