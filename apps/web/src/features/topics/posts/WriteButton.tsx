import { DraftType, PostKind, type TopicDto } from '@ga-app/shared';
import { Hand, Heart, Mic } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { ListKind } from '../domain/posts';
import { useDrafts } from '../queries';
import { PostForm } from './PostForm';

/** The button to add to one list of a topic. It opens the form in a dialog. */
export function WriteButton({
  topic,
  kind,
  isProcedural = false,
}: {
  topic: TopicDto;
  kind: ListKind;
  /** A question about the procedure, such as to hold a vote. */
  isProcedural?: boolean;
}) {
  const { t } = useTranslation();
  const [isWriting, setIsWriting] = useState(false);
  const drafts = useDrafts(topic.id);
  if (!(isProcedural ? topic.canAskProcedural : topic.canPost)) return null;
  const isQuestion = kind === PostKind.QUESTION;
  // The draft of an ordinary question is not one about the procedure.
  const hasDraft = isQuestion && !isProcedural;
  const Icon = isProcedural ? Hand : isQuestion ? Mic : Heart;
  return (
    <>
      <Button
        variant={isProcedural ? 'procedural' : isQuestion ? 'default' : 'appreciation'}
        disabled={hasDraft && drafts.isLoading}
        onClick={() => setIsWriting(true)}
      >
        {t(isProcedural ? 'topics.procedural.ask' : `topics.live.write.${kind}`)}
        <Icon className="size-4" aria-hidden="true" />
      </Button>
      {isWriting && (
        <PostForm
          topic={topic}
          kind={kind}
          isProcedural={isProcedural}
          draft={
            hasDraft
              ? drafts.data?.drafts.find((draft) => draft.type === DraftType.QUESTION)
              : undefined
          }
          onDone={() => setIsWriting(false)}
        />
      )}
    </>
  );
}
