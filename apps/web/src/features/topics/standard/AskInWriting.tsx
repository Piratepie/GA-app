import { DraftType, type TopicDto } from '@ga-app/shared';
import { Mic } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useDrafts } from '../queries';
import { QuestionForm } from './QuestionForm';

/** The big button to ask in a topic with written questions. */
export function AskInWriting({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const [isAsking, setIsAsking] = useState(false);
  const drafts = useDrafts(topic.id);
  if (!topic.canPost || !drafts.data) return null;
  return (
    <>
      <Button size="lg" className="w-full" onClick={() => setIsAsking(true)}>
        {t('topics.live.write.QUESTION')}
        <Mic className="size-5 shrink-0" aria-hidden="true" />
      </Button>
      <Dialog open={isAsking} onOpenChange={setIsAsking}>
        <DialogContent>
          <DialogTitle>{t('topics.live.write.QUESTION')}</DialogTitle>
          <QuestionForm
            topicId={topic.id}
            draft={drafts.data.drafts.find((draft) => draft.type === DraftType.QUESTION)}
            onDone={() => setIsAsking(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
