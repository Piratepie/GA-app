import { LiveMessageType, type TopicDto } from '@ga-app/shared';
import { Heart, Mic } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { wallTypes } from '../domain/messages';
import { MessageForm } from './MessageForm';

/** The two big buttons to take part. Each opens its form in a dialog. */
export function AskInLiveTopic({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const [writing, setWriting] = useState<LiveMessageType>();
  if (!topic.canPost) {
    const reason = topic.willOpenAt ? 'opensByItself' : topic.isClosed ? 'waiting' : 'notAllowed';
    return <p className="text-muted-foreground">{t(`topics.live.${reason}`)}</p>;
  }
  return (
    <>
      <div className="grid gap-3 sm:grid-flow-col sm:auto-cols-fr">
        {wallTypes(topic).map((type) => {
          const Icon = type === LiveMessageType.QUESTION ? Mic : Heart;
          return (
            <Button
              key={type}
              size="lg"
              variant={type === LiveMessageType.QUESTION ? 'default' : 'appreciation'}
              onClick={() => setWriting(type)}
            >
              {t(`topics.live.write.${type}`)}
              <Icon className="size-5" aria-hidden="true" />
            </Button>
          );
        })}
      </div>
      {writing && <MessageForm topic={topic} type={writing} onDone={() => setWriting(undefined)} />}
    </>
  );
}
