import { Navigate, useLocation, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useTopic } from './api';

/** `/topics/:id` works for both kinds of topics. */
export function TopicRedirectPage() {
  const { id = '' } = useParams();
  const { search } = useLocation();
  const errorMessage = useErrorMessage();
  const { data: topic, error } = useTopic(id);
  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!topic) return <Skeleton className="h-64 w-full" />;
  return (
    <Navigate
      to={`/topics/${id}/${topic.type === 'LIVE' ? 'live' : 'standard'}${search}`}
      replace
    />
  );
}
