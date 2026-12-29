import type { LiveMessageType, TopicDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/lib/AuthContext';
import { useLinkedElement } from '@/lib/useLinkedElement';
import { wallTypes } from '../domain/messages';
import { useLiveTopicUpdates, useMessages } from '../queries';
import { MessageList } from './MessageList';
import { ReportsPanel } from './ReportsPanel';

/** What people ask and appreciate in a live topic. It follows by itself. */
export function Wall({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  useLiveTopicUpdates(topic.id);
  const { data, error } = useMessages(topic.id);
  const linkedId = useLinkedElement('message', data !== undefined);
  const [chosen, setChosen] = useState<LiveMessageType>();
  if (!data) return <NotLoaded error={error} className="h-40" />;

  const { messages } = data;
  const linked = messages.find((message) => message.id === linkedId);
  const types = wallTypes(topic);
  return (
    <div className="space-y-5">
      {linkedId && !linked && <Alert variant="warning">{t('topics.link.messageGone')}</Alert>}
      {can('topics.moderate') && <ReportsPanel topicId={topic.id} messages={messages} />}
      <Tabs
        value={types.find((type) => type === (chosen ?? linked?.type)) ?? 'QUESTION'}
        onValueChange={(value) => setChosen(types.find((type) => type === value))}
      >
        <TabsList>
          {types.map((type) => (
            <TabsTrigger key={type} value={type} className="flex-1 text-base">
              {t(`topics.live.lists.${type}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {types.map((type) => (
          // Mounted all the time, so that switching keeps the filters.
          <TabsContent key={type} value={type} keepMounted>
            <h2 className="sr-only">{t(`topics.live.lists.${type}`)}</h2>
            <MessageList
              topic={topic}
              type={type}
              messages={messages.filter((message) => message.type === type)}
              linkedId={linkedId}
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
