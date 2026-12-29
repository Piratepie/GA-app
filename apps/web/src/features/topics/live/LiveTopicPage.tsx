import { TopicType } from '@ga-app/shared';
import { Navigate, useParams } from 'react-router';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { TopicPage } from '../components/TopicPage';
import { useTopic } from '../queries';

export function LiveTopicPage() {
  const { id = '' } = useParams();
  const topic = useTopic(id);

  if (!topic.data) return <PageNotLoaded error={topic.error} />;
  if (topic.data.type !== TopicType.LIVE) return <Navigate to={`/topics/${id}/standard`} replace />;
  return <TopicPage key={topic.data.id} topic={topic.data} />;
}
