import type { CommunicationDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { useCloseWindow } from '@/components/layout/editor-route';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { StatisticsDialog } from '@/components/statistics/StatisticsDialog';
import { ActionBar } from '@/components/ui/action-bar';
import { Avatar } from '@/components/ui/avatar';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { DialogTitle } from '@/components/ui/dialog';
import { EditButton } from '@/components/ui/edit-button';
import { RichText } from '@/components/ui/rich-text';
import { LinkedDates } from '@/features/calendar';
import { useAuth } from '@/lib/AuthContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { usePageTitle } from '@/lib/usePageTitle';
import { ArticleBadges, Byline } from './components';
import { useArchiveArticle, useArticle, useDeleteArticle } from './queries';

/** An article, in a window above the page where somebody chose it. */
export function ArticlePage() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const { data, error } = useArticle(id);

  if (!data) return <PageNotLoaded error={error} />;
  return <Article article={data} canManage={can('news.manage')} />;
}

function Article({ article, canManage }: { article: CommunicationDto; canManage: boolean }) {
  const { id, name, authorName, brief, imageUrl, content } = article;
  usePageTitle(name);
  return (
    <article className="space-y-5 sm:px-4 sm:pb-4">
      {/* The button to close the window stands at the end of this row. */}
      <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2 pe-10">
        {authorName && <Avatar name={authorName} />}
        <div className="min-w-0 flex-1 space-y-1">
          <Byline article={article} />
          <ArticleBadges article={article} />
        </div>
        {canManage && <ManagerActions article={article} />}
      </div>
      <DialogTitle
        isPage
        className="pe-0 font-display text-3xl font-semibold wrap-anywhere sm:text-4xl"
      >
        {name}
      </DialogTitle>
      {brief && <p className="text-xl leading-relaxed wrap-anywhere">{brief}</p>}
      {imageUrl && (
        <img
          src={imageUrl}
          alt=""
          className="max-h-[26rem] w-full rounded-xl bg-workspace object-contain"
        />
      )}
      <RichText html={content} className="text-base leading-relaxed" />
      <div className="empty:hidden">
        <LinkedDates type="COMMUNICATION" id={id} name={name} />
      </div>
    </article>
  );
}

function ManagerActions({ article }: { article: CommunicationDto }) {
  const { t } = useTranslation();
  const close = useCloseWindow();
  const { can } = useAuth();
  const notifyError = useNotifyError();
  const archive = useArchiveArticle(article.id);
  const remove = useDeleteArticle(article.id);
  const [open, setOpen] = useState<'delete' | 'statistics' | null>(null);
  const isArchived = article.archivedAt !== null;

  return (
    <>
      <ActionBar
        label={t('news.manage')}
        align="end"
        more={[
          can('statistics.view') && {
            label: t('statistics.title'),
            onSelect: () => setOpen('statistics'),
          },
          { label: t('news.duplicate'), to: `/news/new?copyOf=${article.id}`, editor: true },
          {
            label: t(isArchived ? 'common.unarchive' : 'common.archive'),
            disabled: archive.isPending,
            onSelect: () => archive.mutate(!isArchived, { onError: notifyError }),
          },
          { label: t('common.delete'), onSelect: () => setOpen('delete'), isDestructive: true },
        ]}
      >
        <EditButton to={`/news/${article.id}/edit`} />
      </ActionBar>
      {open === 'delete' && (
        <DeleteDialog
          title={t('dashboard.deleteTitle', { name: article.name })}
          description={t('dashboard.deleteText')}
          onClose={() => setOpen(null)}
          onDelete={async () => {
            await remove.mutateAsync(undefined);
            void close();
          }}
        />
      )}
      {open === 'statistics' && (
        <StatisticsDialog
          entityType="COMMUNICATIONS"
          entityId={article.id}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
