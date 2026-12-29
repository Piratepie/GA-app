import type { AnswerDto, DraftDto, QuestionDto, TopicDto } from '@ga-app/shared';
import { PartyPopper, ThumbsUp } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useCopyLink } from '@/components/CopyLinkButton';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useAuth } from '@/lib/AuthContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { Post } from '../components/Post';
import { ReactionButton } from '../components/ReactionButton';
import { questionLink } from '../domain/links';
import type { ReactionTarget } from '../domain/reactions';
import { useDeleteAnswer, useDeleteQuestion, useReaction } from '../queries';
import { AnswerForm } from './AnswerForm';
import { QuestionForm } from './QuestionForm';

/** Toggles a reaction and shows a message when that is refused. */
function useToggleReaction(target: ReactionTarget) {
  const notifyError = useNotifyError();
  const reaction = useReaction(target);
  return {
    isPending: reaction.isPending,
    toggle: (active: boolean) => reaction.mutate(active, { onError: notifyError }),
  };
}

export function QuestionRow({
  topic,
  question,
  answerDraft,
  linkedAnswerId = null,
}: {
  topic: TopicDto;
  question: QuestionDto;
  answerDraft: DraftDto | undefined;
  /** The answer a link points at. */
  linkedAnswerId?: string | null;
}) {
  const { t } = useTranslation();
  const { user, can } = useAuth();
  const [editing, setEditing] = useState(false);
  const [answering, setAnswering] = useState(false);
  const upvotes = { topicId: topic.id, type: 'question', id: question.id } as const;
  const upvote = useToggleReaction(upvotes);
  const deleteQuestion = useDeleteQuestion(topic.id, question.id);

  return (
    <Post
      reaction={
        <ReactionButton
          icon={ThumbsUp}
          label={t('topics.upvote')}
          count={question.numOfUpvotes}
          active={question.hasUpvoted}
          disabled={!topic.canReact || upvote.isPending}
          onToggle={upvote.toggle}
          target={upvotes}
        />
      }
      title={
        <Link
          to={questionLink(topic.id, question.id)}
          className="underline-offset-4 hover:underline"
        >
          {question.summary}
        </Link>
      }
      text={question.text === question.summary ? '' : question.text}
      form={
        editing && (
          <QuestionForm topicId={topic.id} question={question} onDone={() => setEditing(false)} />
        )
      }
      author={question.author}
      date={question.createdAt}
      actions={
        <>
          {topic.canAnswer && !answering && (
            <Button
              variant="link"
              size="sm"
              className="min-h-0 max-sm:min-h-11"
              onClick={() => setAnswering(true)}
            >
              {t(answerDraft ? 'topics.answers.continue' : 'topics.answers.add')}
            </Button>
          )}
          {question.answers.length === 0 && !answering && <span>{t('topics.answers.none')}</span>}
        </>
      }
      menu={
        !editing && (
          <RowMenu
            name={question.summary}
            path={questionLink(topic.id, question.id)}
            canEdit={
              question.canEdit && (question.author.id === user?.id || can('topics.moderate'))
            }
            onEdit={() => setEditing(true)}
            deleteTitle={t('topics.questions.deleteTitle')}
            onDelete={() => deleteQuestion.mutateAsync()}
          />
        )
      }
    >
      {(question.answers.length > 0 || answering) && (
        <div className="mt-1">
          {question.answers.map((answer) => (
            <Answer
              key={answer.id}
              topic={topic}
              answer={answer}
              isLinked={answer.id === linkedAnswerId}
            />
          ))}
          {answering && (
            <AnswerForm
              topicId={topic.id}
              questionId={question.id}
              draft={answerDraft}
              onDone={() => setAnswering(false)}
            />
          )}
        </div>
      )}
    </Post>
  );
}

function Answer({
  topic,
  answer,
  isLinked,
}: {
  topic: TopicDto;
  answer: AnswerDto;
  isLinked: boolean;
}) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const canEdit =
    (topic.canAnswer && answer.isOwn) || (can('topics.moderate') && !topic.archivedAt);
  const [editing, setEditing] = useState(false);
  const { id, questionId } = answer;
  const name = t('topics.answers.by', { name: answer.author.name });
  const claps = { topicId: topic.id, type: 'answer', id, questionId } as const;
  const clap = useToggleReaction(claps);
  const deleteAnswer = useDeleteAnswer(topic.id, questionId, id);
  return (
    <Post
      id={`answer-${answer.id}`}
      label={name}
      isLinked={isLinked}
      reaction={
        <ReactionButton
          icon={PartyPopper}
          label={t('topics.clap')}
          count={answer.numOfClaps}
          active={answer.hasClapped}
          disabled={!topic.canReact || clap.isPending}
          onToggle={clap.toggle}
          target={claps}
        />
      }
      text={answer.text}
      form={
        editing && (
          <AnswerForm
            topicId={topic.id}
            questionId={questionId}
            answer={answer}
            onDone={() => setEditing(false)}
          />
        )
      }
      author={answer.author}
      date={answer.createdAt}
      menu={
        !editing && (
          <RowMenu
            name={name}
            path={questionLink(topic.id, questionId, id)}
            canEdit={canEdit}
            onEdit={() => setEditing(true)}
            deleteTitle={t('topics.answers.deleteTitle')}
            onDelete={() => deleteAnswer.mutateAsync()}
          />
        )
      }
    />
  );
}

function RowMenu({
  name,
  path,
  canEdit,
  onEdit,
  deleteTitle,
  onDelete,
}: {
  name: string;
  /** For the link that people can copy. */
  path: string;
  canEdit: boolean;
  onEdit: () => void;
  deleteTitle: string;
  onDelete: () => Promise<unknown>;
}): ReactNode {
  const { t } = useTranslation();
  const copyLink = useCopyLink();
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <ActionBar
        isInRow
        label={name}
        more={[
          { label: t('common.link.copy'), onSelect: () => void copyLink(path) },
          canEdit && { label: t('common.edit'), onSelect: onEdit },
          canEdit && {
            label: t('common.delete'),
            onSelect: () => setDeleting(true),
            isDestructive: true,
          },
        ]}
      />
      <ConfirmDialog
        open={deleting}
        title={deleteTitle}
        confirmLabel={t('common.delete')}
        destructive
        onClose={() => setDeleting(false)}
        onConfirm={onDelete}
      />
    </>
  );
}
