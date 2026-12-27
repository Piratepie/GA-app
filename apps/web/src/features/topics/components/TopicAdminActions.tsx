import type { TopicDto } from '@ga-app/shared';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { StatisticsDialog } from '@/components/statistics/StatisticsDialog';
import { ActionBar } from '@/components/ui/action-bar';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { apiUrl } from '@/lib/basePath';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { type TopicAction, useDeleteTopic, useTopicAction } from '../api';
import { RelatedTopicsDialog } from './RelatedTopicsDialog';

/** For who may only moderate too, so it is not only in the bar of the administrators. */
export const projectorAction = (topicId: string, t: TFunction) => ({
  label: t('common.showOnProjector'),
  to: `/topics/${topicId}/live/projector`,
});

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
    <Button variant="outline" disabled={action.isPending} onClick={() => void run(name)}>
      {label}
    </Button>
  );

  const menuAction = (name: TopicAction, label: string) => ({
    label,
    disabled: action.isPending,
    onSelect: () => void run(name),
  });

  return (
    <>
      <ActionBar
        label={t('topics.admin.label')}
        more={[
          topic.type === 'LIVE' && projectorAction(topic.id, t),
          { label: t('topics.admin.related'), onSelect: () => setRelating(true) },
          { label: t('topics.admin.export'), downloadHref: apiUrl(`/topics/${topic.id}/export`) },
          can('statistics.view') && {
            label: t('statistics.title'),
            onSelect: () => setShowStatistics(true),
          },
          menuAction('duplicate', t('topics.admin.duplicate')),
          topic.archivedAt
            ? menuAction('unarchive', t('common.unarchive'))
            : menuAction('archive', t('common.archive')),
          { label: t('common.delete'), onSelect: () => setDeleting(true), isDestructive: true },
        ]}
      >
        {!topic.archivedAt &&
          (topic.isClosed
            ? actionButton('open', t('topics.admin.open'))
            : actionButton('close', t('topics.admin.close')))}
        <Link to={`/topics/${topic.id}/edit`} className={buttonVariants({ variant: 'outline' })}>
          {t('common.edit')}
        </Link>
      </ActionBar>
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
      {showStatistics && (
        <StatisticsDialog
          entityType="TOPICS"
          entityId={topic.id}
          onClose={() => setShowStatistics(false)}
        />
      )}
    </>
  );
}
