import type { TopicDto } from '@ga-app/shared';
import {
  Archive,
  ChartColumn,
  CirclePlay,
  CircleStop,
  Copy,
  Download,
  Link2,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { StatisticsDialog } from '@/components/statistics/StatisticsDialog';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { EditButton } from '@/components/ui/edit-button';
import { useAuth } from '@/lib/AuthContext';
import { apiUrl } from '@/lib/basePath';
import { useNotifyError } from '@/lib/useNotifyError';
import type { TopicAction } from '../domain/topic';
import { useDeleteTopic, useTopicAction } from '../queries';
import { RelatedTopicsDialog } from './RelatedTopicsDialog';

/** To open and close it, which happens in the room, and to edit. The rest is in the menu. */
export function TopicAdminActions({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const navigate = useNavigate();
  const onError = useNotifyError();
  const action = useTopicAction(topic.id);
  const deleteTopic = useDeleteTopic(topic.id);
  const [deleting, setDeleting] = useState(false);
  const [showStatistics, setShowStatistics] = useState(false);
  const [relating, setRelating] = useState(false);
  const run = (name: TopicAction) => action.mutate(name, { onError });

  return (
    <>
      <ActionBar
        isInRow
        label={t('topics.admin.label')}
        more={[
          { label: t('topics.admin.related'), icon: Link2, onSelect: () => setRelating(true) },
          {
            label: t('topics.admin.duplicate'),
            icon: Copy,
            disabled: action.isPending,
            onSelect: () =>
              action.mutate('duplicate', {
                onSuccess: (copy) => navigate(`/topics/${copy.id}/edit`),
                onError,
              }),
          },
          can('statistics.view') && {
            label: t('statistics.title'),
            icon: ChartColumn,
            onSelect: () => setShowStatistics(true),
          },
          {
            label: t('topics.admin.export'),
            icon: Download,
            downloadHref: apiUrl(`/topics/${topic.id}/export`),
          },
          {
            label: t(topic.archivedAt ? 'common.unarchive' : 'common.archive'),
            icon: Archive,
            disabled: action.isPending,
            onSelect: () => run(topic.archivedAt ? 'unarchive' : 'archive'),
          },
          {
            label: t('common.delete'),
            icon: Trash2,
            onSelect: () => setDeleting(true),
            isDestructive: true,
          },
        ]}
      >
        {!topic.archivedAt && (
          <Button
            variant={topic.isClosed ? 'default' : 'outline'}
            disabled={action.isPending}
            onClick={() => run(topic.isClosed ? 'open' : 'close')}
          >
            {topic.isClosed ? (
              <CirclePlay className="size-4" aria-hidden="true" />
            ) : (
              <CircleStop className="size-4" aria-hidden="true" />
            )}
            {t(topic.isClosed ? 'topics.admin.open' : 'topics.admin.close')}
          </Button>
        )}
        <EditButton to={`/topics/${topic.id}/edit`} />
      </ActionBar>
      {relating && <RelatedTopicsDialog topicId={topic.id} onClose={() => setRelating(false)} />}
      {showStatistics && (
        <StatisticsDialog
          entityType="TOPICS"
          entityId={topic.id}
          onClose={() => setShowStatistics(false)}
        />
      )}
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
    </>
  );
}
