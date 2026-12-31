import { type DraftDto, type PostDto, PostKind, type TopicDto } from '@ga-app/shared';
import { Heart, ThumbsUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { useNotifyError } from '@/lib/useNotifyError';
import { ReactionButton } from '../components/ReactionButton';
import { postLink } from '../domain/links';
import { postRights } from '../domain/posts';
import { useReaction } from '../queries';
import { Answer } from './Answer';
import { AnswerForm } from './AnswerForm';
import { PostMenu } from './PostMenu';
import { PostText } from './PostText';
import { useViewer } from './useViewer';

/** A question with its answers, or an appreciation. Your own has a blue edge. */
export function PostCard({
  topic,
  post,
  numOfQuestions,
  linkedId,
  answerDraft,
  isInNow,
}: {
  topic: TopicDto;
  post: PostDto;
  /** How many questions the author asked here. */
  numOfQuestions?: number | undefined;
  /** What a link points at: this, one of its answers or something else. */
  linkedId: string | null;
  answerDraft: DraftDto | undefined;
  /** On the page Now people only take part. */
  isInNow: boolean;
}) {
  const { t } = useTranslation();
  const onError = useNotifyError();
  const viewer = useViewer(isInNow);
  const reaction = useReaction(topic.id, post.id);
  const [isAnswering, setIsAnswering] = useState(false);
  const { canAnswer } = postRights(topic, post, viewer);

  return (
    <article
      id={`post-${post.id}`}
      tabIndex={-1}
      className={cn(
        'scroll-mt-24 space-y-0.5 py-3',
        post.isOwn && 'border-s-4 border-s-primary ps-3',
        post.id === linkedId && 'ring-2 ring-primary ring-offset-8 ring-offset-background',
      )}
    >
      <PostText
        post={post}
        numOfQuestions={numOfQuestions}
        showsDate
        votes={
          <ReactionButton
            icon={post.kind === PostKind.QUESTION ? ThumbsUp : Heart}
            label={t('topics.upvote')}
            count={post.numOfReactions}
            active={post.hasReacted}
            disabled={!topic.canReact || reaction.isPending}
            onToggle={(isOn) => reaction.mutate(isOn, { onError })}
            topicId={topic.id}
            postId={post.id}
          />
        }
        actions={<PostMenu topic={topic} post={post} viewer={viewer} />}
      >
        {post.sameAs && (
          <p className="text-sm break-words">
            {t('topics.duplicates.sameAs')}{' '}
            <Link
              to={postLink(post.sameAs.topic.id, post.sameAs.id)}
              className="inline-flex min-h-11 items-center font-medium text-esn-cyan-text underline underline-offset-4"
            >
              <span className="min-w-0 break-words">{post.sameAs.summary}</span>
            </Link>
            {post.sameAs.topic.id !== topic.id && ` (${post.sameAs.topic.name})`}
          </p>
        )}
      </PostText>
      {post.answers.length > 0 && (
        <ul
          aria-label={t('topics.answers.title')}
          className="ms-1 space-y-3 border-s-2 border-border ps-4 pt-1"
        >
          {post.answers.map((answer) => (
            <li key={answer.id}>
              <Answer
                topic={topic}
                answer={answer}
                viewer={viewer}
                isLinked={answer.id === linkedId}
              />
            </li>
          ))}
        </ul>
      )}
      {canAnswer && !isAnswering && (
        <Button variant="link" size="sm" className="px-0" onClick={() => setIsAnswering(true)}>
          {t(answerDraft ? 'topics.answers.continue' : 'topics.answers.add')}
        </Button>
      )}
      {isAnswering && (
        <AnswerForm
          topicId={topic.id}
          questionId={post.id}
          draft={answerDraft}
          onDone={() => setIsAnswering(false)}
        />
      )}
    </article>
  );
}
