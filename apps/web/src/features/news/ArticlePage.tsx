import type { CommunicationDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { StatisticsDialog } from '@/components/statistics/StatisticsDialog';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { RichText } from '@/components/ui/rich-text';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { LinkedDates } from '@/features/calendar';
import { useAuth } from '@/lib/AuthContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useArchiveArticle, useArticle, useDeleteArticle } from './api';
import { ArticleBadges, Byline } from './components';

export function ArticlePage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { can } = useAuth();
  const errorMessage = useErrorMessage();
  const { data, error } = useArticle(id);

  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-64 w-full" />;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/news" className="inline-flex min-h-11 items-center text-sm underline">
        {t('news.back')}
      </Link>
      <article>
        <Card>
          {data.imageUrl && (
            <img src={data.imageUrl} alt="" className="max-h-96 w-full rounded-t-xl object-cover" />
          )}
          <div className="space-y-6 p-5 sm:p-8">
            <header className="space-y-3">
              <ArticleBadges article={data} />
              <h1 className="text-3xl font-bold tracking-tight break-words">{data.name}</h1>
              <Byline article={data} />
              {data.brief && <p className="text-lg break-words">{data.brief}</p>}
            </header>
            {can('news.manage') && <ManagerActions article={data} />}
            <RichText html={data.content} className="text-base" />
          </div>
        </Card>
      </article>
      <LinkedDates type="COMMUNICATION" id={id} name={data.name} />
    </div>
  );
}

function ManagerActions({ article }: { article: CommunicationDto }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = useAuth();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const archive = useArchiveArticle(article.id);
  const remove = useDeleteArticle(article.id);
  const [open, setOpen] = useState<'delete' | 'statistics' | null>(null);
  const isArchived = article.archivedAt !== null;

  return (
    <>
      <ActionBar
        label={t('news.manage')}
        more={[
          can('statistics.view') && {
            label: t('statistics.title'),
            onSelect: () => setOpen('statistics'),
          },
          {
            label: t(isArchived ? 'common.unarchive' : 'common.archive'),
            disabled: archive.isPending,
            onSelect: () =>
              archive.mutate(!isArchived, { onError: (err) => notify(errorMessage(err), 'error') }),
          },
          { label: t('common.delete'), onSelect: () => setOpen('delete'), isDestructive: true },
        ]}
      >
        <Link to={`/news/${article.id}/edit`} className={buttonVariants({ variant: 'outline' })}>
          {t('common.edit')}
        </Link>
      </ActionBar>
      <ConfirmDialog
        open={open === 'delete'}
        title={t('dashboard.deleteTitle', { name: article.name })}
        description={t('dashboard.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onClose={() => setOpen(null)}
        onConfirm={async () => {
          await remove.mutateAsync(undefined);
          navigate('/news');
        }}
      />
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
