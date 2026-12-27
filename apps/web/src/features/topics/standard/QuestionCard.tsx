import type { AnswerDto, DraftDto, QuestionDto, TopicDto } from '@ga-app/shared';
import { PartyPopper, ThumbsUp } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/cn';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useDeleteAnswer, useDeleteQuestion, useReaction } from '../api';
import { AuthorLine } from '../components/AuthorLine';
import { ReactionButton } from '../components/ReactionButton';
import { questionLink } from '../links';
import { AnswerForm } from './AnswerForm';
import { QuestionForm } from './QuestionForm';

/** Toggles a reaction and shows a message when that is refused. */
function useToggleReaction(topicId: string, path: string) {
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const reaction = useReaction(topicId, path);
  return {
    isPending: reaction.isPending,
    toggle: (active: boolean) =>
      reaction.mutate(active, { onError: (err) => notify(errorMessage(err), 'error') }),
  };
}

export function QuestionCard({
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
  const [editing, setEditing] = useState(false);
  const [answering, setAnswering] = useState(false);
  const upvotes = `questions/${question.id}/upvotes`;
  const upvote = useToggleReaction(topic.id, upvotes);
  const deleteQuestion = useDeleteQuestion(topic.id, question.id);

  return (
    <Card className="space-y-4 p-5">
      <AuthorLine author={question.author} date={question.createdAt} />
      {editing ? (
        <QuestionForm topicId={topic.id} question={question} onDone={() => setEditing(false)} />
      ) : (
        <div className="space-y-2">
          <h3 className="font-semibold break-words text-foreground">
            <Link
              to={questionLink(topic.id, question.id)}
              className="underline-offset-4 hover:underline"
            >
              {question.summary}
            </Link>
          </h3>
          {question.text && (
            <p className="text-base break-words whitespace-pre-wrap text-foreground">
              {question.text}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <ReactionButton
          icon={ThumbsUp}
          label={t('topics.upvote')}
          count={question.numOfUpvotes}
          active={question.hasUpvoted}
          disabled={!topic.canReact || upvote.isPending}
          onToggle={upvote.toggle}
          topicId={topic.id}
          reactorsPath={upvotes}
        />
        <CopyLinkButton path={questionLink(topic.id, question.id)} to={question.summary} />
        {topic.canAnswer && !answering && (
          <Button variant="outline" onClick={() => setAnswering(true)}>
            {t(answerDraft ? 'topics.answers.continue' : 'topics.answers.add')}
          </Button>
        )}
        {question.canEdit && !editing && (
          <EditActions
            name={question.summary}
            onEdit={() => setEditing(true)}
            deleteTitle={t('topics.questions.deleteTitle')}
            onDelete={() => deleteQuestion.mutateAsync(undefined)}
          />
        )}
      </div>
      {(question.answers.length > 0 || answering) && (
        <div className="space-y-5 border-l-4 border-esn-cyan pl-4">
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
    </Card>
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
  const claps = `questions/${answer.questionId}/answers/${answer.id}/claps`;
  const clap = useToggleReaction(topic.id, claps);
  const deleteAnswer = useDeleteAnswer(topic.id, answer.questionId, answer.id);
  return (
    <article
      id={`answer-${answer.id}`}
      tabIndex={-1}
      className={cn('scroll-mt-24 space-y-3', isLinked && 'rounded-lg p-3 ring-2 ring-primary')}
      aria-label={t('topics.answers.by', { name: answer.author.name })}
    >
      <AuthorLine author={answer.author} date={answer.createdAt} />
      {editing ? (
        <AnswerForm
          topicId={topic.id}
          questionId={answer.questionId}
          answer={answer}
          onDone={() => setEditing(false)}
        />
      ) : (
        <p className="text-base break-words whitespace-pre-wrap text-foreground">{answer.text}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <ReactionButton
          icon={PartyPopper}
          label={t('topics.clap')}
          count={answer.numOfClaps}
          active={answer.hasClapped}
          disabled={!topic.canReact || clap.isPending}
          onToggle={clap.toggle}
          topicId={topic.id}
          reactorsPath={claps}
        />
        <CopyLinkButton
          path={questionLink(topic.id, answer.questionId, answer.id)}
          to={t('topics.answers.by', { name: answer.author.name })}
        />
        {canEdit && !editing && (
          <EditActions
            name={t('topics.answers.by', { name: answer.author.name })}
            onEdit={() => setEditing(true)}
            deleteTitle={t('topics.answers.deleteTitle')}
            onDelete={() => deleteAnswer.mutateAsync(undefined)}
          />
        )}
      </div>
    </article>
  );
}

function EditActions({
  name,
  onEdit,
  deleteTitle,
  onDelete,
}: {
  name: string;
  onEdit: () => void;
  deleteTitle: string;
  onDelete: () => Promise<unknown>;
}): ReactNode {
  const { t } = useTranslation();
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <ActionBar
        isInRow
        label={name}
        more={[
          { label: t('common.edit'), onSelect: onEdit },
          { label: t('common.delete'), onSelect: () => setDeleting(true), isDestructive: true },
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
