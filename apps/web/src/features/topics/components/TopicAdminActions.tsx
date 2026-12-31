import { type TopicDto, TopicType } from '@ga-app/shared';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { StatisticsDialog } from '@/components/statistics/StatisticsDialog';
import { ActionBar } from '@/components/ui/action-bar';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { EditButton } from '@/components/ui/edit-button';
import { useAuth } from '@/lib/AuthContext';
import { apiUrl } from '@/lib/basePath';
import { useNotifyError } from '@/lib/useNotifyError';
import type { TopicAction } from '../domain/topic';
import { useDeleteTopic, useTopicAction } from '../queries';
import { RelatedTopicsDialog } from './RelatedTopicsDialog';

/** For who may only moderate too, so it is not only in the bar of the administrators. */
const projectorAction = (topicId: string, t: TFunction) => ({
  label: t('common.showOnProjector'),
  to: `/topics/${topicId}/live/projector`,
});

/** Edit opens the form with everything about the topic. The rest is in the menu. */
export function TopicAdminActions({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const navigate = useNavigate();
  const notifyError = useNotifyError();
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
      notifyError(err);
    }
  };
  const menuAction = (name: TopicAction, label: string) => ({
    label,
    disabled: action.isPending,
    onSelect: () => void run(name),
  });

  return (
    <>
      <ActionBar
        isInRow
        label={t('topics.admin.label')}
        more={[
          !topic.archivedAt &&
            (topic.isClosed
              ? menuAction('open', t('topics.admin.open'))
              : menuAction('close', t('topics.admin.close'))),
          topic.type === TopicType.LIVE && projectorAction(topic.id, t),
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
        <EditButton to={`/topics/${topic.id}/edit`} />
      </ActionBar>
      {relating && <RelatedTopicsDialog topicId={topic.id} onClose={() => setRelating(false)} />}
      {deleting && (
        <DeleteDialog
          title={t('topics.admin.deleteTitle')}
          description={t('topics.admin.deleteText')}
          onClose={() => setDeleting(false)}
          onDelete={async () => {
            await deleteTopic.mutateAsync();
            navigate('/topics');
          }}
        />
      )}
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
