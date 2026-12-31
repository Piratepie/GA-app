import { Expand } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { FloatingLink } from '@/components/ui/floating-link';
import { Wall } from '../posts/Wall';
import { useTopic } from '../queries';
import { TopicAbout, TopicLinks } from './TopicAbout';
import { TopicCard } from './TopicCard';

/** A topic: what it is, the buttons to take part, and what people wrote. */
export function Topic({
  id,
  isInNow = false,
}: {
  id: string;
  /** On the page Now people take part. Who runs the topic does that on its own page. */
  isInNow?: boolean;
}) {
  const { data: topic, error } = useTopic(id);
  // On a phone the messages matter more than the text.
  const [showsDetails, setShowsDetails] = useState(
    () => window.matchMedia?.('(min-width: 64rem)').matches ?? true,
  );
  if (!topic) return <PageNotLoaded error={error} />;

  return (
    <div className="space-y-6">
      <TopicCard
        topic={topic}
        isInNow={isInNow}
        showsDetails={showsDetails}
        onToggleDetails={() => setShowsDetails(!showsDetails)}
      />
      {showsDetails && (
        <div className="space-y-5 empty:hidden">
          <TopicAbout topic={topic} />
          <TopicLinks topic={topic} />
        </div>
      )}
      <Wall topic={topic} isInNow={isInNow} />
      <FullScreenLink topicId={topic.id} isInNow={isInNow} />
    </div>
  );
}

/** Always in sight, so that nobody has to look for it. A phone is too small to show to a room. */
function FullScreenLink({ topicId, isInNow }: { topicId: string; isInNow: boolean }) {
  const { t } = useTranslation();
  return (
    <FloatingLink
      to={`/topics/${topicId}/projector`}
      state={{ isFromNow: isInNow }}
      label={t('topics.live.fullScreen')}
      icon={Expand}
      className="max-sm:hidden"
    />
  );
}
