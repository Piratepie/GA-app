import { Navigate, useLocation, useParams } from 'react-router';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { useTopic } from './api';

/** `/topics/:id` works for both kinds of topics. */
export function TopicRedirectPage() {
  const { id = '' } = useParams();
  const { search } = useLocation();
  const { data: topic, error } = useTopic(id);
  if (!topic) return <PageNotLoaded error={error} />;
  return (
    <Navigate
      to={`/topics/${id}/${topic.type === 'LIVE' ? 'live' : 'standard'}${search}`}
      replace
    />
  );
}
