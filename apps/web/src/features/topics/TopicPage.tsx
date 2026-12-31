import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useParams, useSearchParams } from 'react-router';
import { BackLink } from '@/components/layout/BackLink';
import { Topic } from './components/Topic';
import { postLink } from './domain/links';

/** One page for every topic. */
export function TopicPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <BackLink to="/topics">{t('topics.back')}</BackLink>
      <Topic key={id} id={id} />
    </div>
  );
}

/** Links from before live topics and questions with answers had the same address, as in old e-mails. */
export function OldTopicAddress() {
  const { id = '' } = useParams();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const postId = params.get('answer') ?? params.get('question') ?? params.get('message');
  if (postId) return <Navigate to={postLink(id, postId)} replace />;
  return (
    <Navigate to={`/topics/${id}${pathname.endsWith('/projector') ? '/projector' : ''}`} replace />
  );
}
