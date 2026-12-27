import type { CommunicationDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { StatisticsDialog } from '@/components/statistics/StatisticsDialog';
import { ActionBar } from '@/components/ui/action-bar';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { RichText } from '@/components/ui/rich-text';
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
  const { data, error } = useArticle(id);

  if (!data) return <PageNotLoaded error={error} />;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={data.name}
        back={{ to: '/news', label: t('news.back') }}
        badges={<ArticleBadges article={data} />}
      >
        <Byline article={data} />
        {can('news.manage') && <ManagerActions article={data} />}
      </PageHeader>
      <article>
        <Card>
          {data.imageUrl && (
            <img src={data.imageUrl} alt="" className="max-h-96 w-full rounded-t-xl object-cover" />
          )}
          <div className="space-y-6 p-5 sm:p-8">
            {data.brief && <p className="text-lg break-words">{data.brief}</p>}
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
