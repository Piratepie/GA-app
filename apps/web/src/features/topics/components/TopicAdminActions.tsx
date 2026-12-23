import type { TopicDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { StatisticsDialog } from '@/components/statistics/StatisticsDialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { apiUrl } from '@/lib/basePath';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { type TopicAction, useDeleteTopic, useTopicAction } from '../api';
import { RelatedTopicsDialog } from './RelatedTopicsDialog';

export function TopicAdminActions({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const action = useTopicAction(topic.id);
  const deleteTopic = useDeleteTopic(topic.id);
  const [deleting, setDeleting] = useState(false);
  const [showStatistics, setShowStatistics] = useState(false);
  const [relating, setRelating] = useState(false);

  const run = async (name: TopicAction) => {
    try {
      const result = await action.mutateAsync(name);
      if (name === 'duplicate') navigate(`/topics/${result.id}/edit`);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };
  const actionButton = (name: TopicAction, label: string) => (
    <Button size="sm" variant="outline" disabled={action.isPending} onClick={() => void run(name)}>
      {label}
    </Button>
  );

  return (
    <fieldset className="flex flex-wrap gap-2" aria-label={t('topics.admin.label')}>
      {!topic.archivedAt &&
        (topic.isClosed
          ? actionButton('open', t('topics.admin.open'))
          : actionButton('close', t('topics.admin.close')))}
      <Link
        to={`/topics/${topic.id}/edit`}
        className={buttonVariants({ size: 'sm', variant: 'outline' })}
      >
        {t('common.edit')}
      </Link>
      <Button size="sm" variant="outline" onClick={() => setRelating(true)}>
        {t('topics.admin.related')}
      </Button>
      {actionButton('duplicate', t('topics.admin.duplicate'))}
      <a
        href={apiUrl(`/topics/${topic.id}/export`)}
        className={buttonVariants({ size: 'sm', variant: 'outline' })}
      >
        {t('topics.admin.export')}
      </a>
      {topic.archivedAt
        ? actionButton('unarchive', t('common.unarchive'))
        : actionButton('archive', t('common.archive'))}
      <Button size="sm" variant="outline" onClick={() => setDeleting(true)}>
        {t('common.delete')}
      </Button>

      {relating && <RelatedTopicsDialog topicId={topic.id} onClose={() => setRelating(false)} />}
      <ConfirmDialog
        open={deleting}
        title={t('topics.admin.deleteTitle')}
        description={t('topics.admin.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          await deleteTopic.mutateAsync();
          navigate('/topics');
        }}
      />
      {can('statistics.view') && (
        <Button size="sm" variant="outline" onClick={() => setShowStatistics(true)}>
          {t('statistics.title')}
        </Button>
      )}
      {showStatistics && (
        <StatisticsDialog
          entityType="TOPICS"
          entityId={topic.id}
          onClose={() => setShowStatistics(false)}
        />
      )}
    </fieldset>
  );
}
