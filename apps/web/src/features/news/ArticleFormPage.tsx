import type { CommunicationDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';
import { FormPage } from '@/components/layout/FormPage';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { EventField, NotifyField } from '@/components/publish/fields';
import { PublishField } from '@/components/publish/PublishField';
import { Alert } from '@/components/ui/alert';
import { LongTextField, SwitchField, TextField } from '@/components/ui/fields';
import { ImageField } from '@/components/ui/image-field';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { useAuth } from '@/lib/AuthContext';
import { useDraft } from '@/lib/useDraft';
import { useArticle, useSaveArticle } from './queries';

export function NewArticlePage() {
  const [params] = useSearchParams();
  const copyOf = params.get('copyOf');
  return copyOf ? <CopiedArticle id={copyOf} /> : <ArticleForm />;
}

/** The form with all of another article in it. Nothing is stored before somebody saves it. */
function CopiedArticle({ id }: { id: string }) {
  const { data, error } = useArticle(id);
  if (!data) return <PageNotLoaded error={error} />;
  return <ArticleForm key={data.id} source={data} />;
}

export function EditArticlePage() {
  const { id = '' } = useParams();
  const { data, error } = useArticle(id);
  if (!data) return <PageNotLoaded error={error} />;
  return <ArticleForm key={data.id} article={data} />;
}

const NAME_LENGTH = 200;

function formOf(article: CommunicationDto | undefined, ownName: string) {
  return {
    name: article?.name ?? '',
    brief: article?.brief ?? '',
    content: article?.content ?? '',
    authorName: article ? article.authorName : ownName,
    isPinned: article?.isPinned ?? false,
    /** Null is a draft. */
    publishedSince: article && !article.isDraft ? article.date : null,
    imageMediaId: article?.imageMediaId ?? null,
    eventId: article?.eventId ?? null,
    notifyScheduledAt: article?.notifyScheduledAt ?? null,
  };
}

/** A copy starts as a draft that e-mails nobody. */
const copyOf = (source: CommunicationDto, name: string) => ({
  ...formOf(source, ''),
  name: name.slice(0, NAME_LENGTH),
  isPinned: false,
  publishedSince: null,
  notifyScheduledAt: null,
});

type ArticleValues = ReturnType<typeof formOf>;

interface FieldsProps {
  article: CommunicationDto | undefined;
  source: CommunicationDto | undefined;
  form: ArticleValues;
  change: (patch: Partial<ArticleValues>) => void;
}

function ArticleForm({
  article,
  source,
}: {
  article?: CommunicationDto;
  /** What a new article is a copy of. */
  source?: CommunicationDto;
}) {
  const { t } = useTranslation();
  const { user, can } = useAuth();
  const saveArticle = useSaveArticle(article?.id);
  const [form, change] = useDraft(() =>
    source
      ? copyOf(source, t('news.copyName', { name: source.name }))
      : formOf(article, `${user?.firstName} ${user?.lastName}`),
  );

  if (!can('news.manage')) return <Alert variant="error">{t('errors.FORBIDDEN')}</Alert>;

  const save = async () => {
    const { publishedSince, ...fields } = form;
    const { id } = await saveArticle.mutateAsync({
      ...fields,
      isDraft: publishedSince === null,
      date: publishedSince ?? 'now',
    });
    return `/news/${id}`;
  };

  return (
    <FormPage
      title={t(article ? 'news.edit' : 'news.new')}
      back={
        article
          ? { to: `/news/${article.id}`, label: article.name }
          : { to: '/news', label: t('news.all') }
      }
      submitLabel={t(article ? 'common.save' : 'common.create')}
      onSave={save}
      sections={[
        {
          id: 'content',
          label: t('common.formTabs.content'),
          content: (
            <>
              <TextField
                id="article-name"
                label={t('news.name')}
                value={form.name}
                onChange={(value) => change({ name: value })}
                required
                maxLength={NAME_LENGTH}
              />
              <LongTextField
                id="article-brief"
                label={t('news.brief')}
                hint={t('news.briefHint')}
                className="min-h-16"
                rows={2}
                value={form.brief}
                onChange={(value) => change({ brief: value })}
                maxLength={500}
              />
              <RichTextEditor
                label={t('news.content')}
                value={form.content}
                onChange={(content) => change({ content })}
              />
              <PublishingFields article={article} source={source} form={form} change={change} />
            </>
          ),
        },
      ]}
    />
  );
}

function PublishingFields({ article, source, form, change }: FieldsProps) {
  const { t } = useTranslation();
  return (
    <>
      <ImageField
        id="article-image"
        label={t('news.image')}
        value={form.imageMediaId}
        onChange={(imageMediaId) => change({ imageMediaId })}
      />
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <TextField
          id="article-author"
          label={t('news.author')}
          hint={t('news.authorHint')}
          value={form.authorName}
          onChange={(value) => change({ authorName: value })}
          maxLength={140}
        />
        <EventField
          id="article-event"
          value={form.eventId}
          current={article ?? source}
          onChange={(eventId) => change({ eventId })}
        />
      </div>
      <PublishField
        id="article-publish"
        value={form.publishedSince}
        isPublished={article !== undefined && !article.isDraft && !article.isScheduled}
        onChange={(publishedSince) => change({ publishedSince })}
      />
      <SwitchField
        id="article-pinned"
        label={t('news.pin')}
        checked={form.isPinned}
        onCheckedChange={(isPinned) => change({ isPinned })}
      />
      <NotifyField
        id="article-notify"
        value={form.notifyScheduledAt}
        notifiedAt={article?.notifiedAt ?? null}
        onChange={(notifyScheduledAt) => change({ notifyScheduledAt })}
      />
    </>
  );
}
