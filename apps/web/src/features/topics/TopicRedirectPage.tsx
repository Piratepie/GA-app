import { Navigate, useLocation, useParams } from 'react-router';
import { NotLoaded } from '@/components/ui/not-loaded';
import { useTopic } from './api';

/** `/topics/:id` works for both kinds of topics. */
export function TopicRedirectPage() {
  const { id = '' } = useParams();
  const { search } = useLocation();
  const { data: topic, error } = useTopic(id);
  if (!topic) return <NotLoaded error={error} />;
  return (
    <Navigate
      to={`/topics/${id}/${topic.type === 'LIVE' ? 'live' : 'standard'}${search}`}
      replace
    />
  );
}
