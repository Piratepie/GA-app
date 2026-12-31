import {
  type DraftDto,
  DraftType,
  MAX_SUMMARY_LENGTH,
  type PostDto,
  PostKind,
  type TopicDto,
} from '@ga-app/shared';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useNotifyError } from '@/lib/useNotifyError';
import { SimilarQuestions } from '../components/SimilarQuestions';
import { canPostAnonymously, type ListKind } from '../domain/posts';
import { useCreatePost, useDeleteDraft, useEditPost, useSaveDraft } from '../queries';

/**
 * To ask a question, to change one, or to say thank you. What somebody wrote is not lost by
 * accident, and a question can wait as a draft.
 */
export function PostForm({
  topic,
  kind,
  isProcedural = false,
  question,
  draft,
  onDone,
}: {
  topic: TopicDto;
  kind: ListKind;
  isProcedural?: boolean;
  /** The one to change. */
  question?: PostDto;
  /** A question that this person did not finish before. */
  draft?: DraftDto | undefined;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const onError = useNotifyError();
  const begin = {
    summary: question?.summary ?? draft?.summary ?? '',
    text: question?.text ?? draft?.text ?? '',
  };
  const [summary, setSummary] = useState(begin.summary);
  const [text, setText] = useState(begin.text);
  const [anonymous, setAnonymous] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const create = useCreatePost(topic.id);
  const edit = useEditPost(topic.id, question?.id ?? '');
  const saveDraft = useSaveDraft(topic.id);
  const deleteDraft = useDeleteDraft(topic.id);
  const isQuestion = kind === PostKind.QUESTION;
  const canBeAnonymous = canPostAnonymously(topic, kind);

  const submit = async () => {
    if (question) return edit.mutateAsync({ summary, text });
    const signature = { anonymous: canBeAnonymous && anonymous };
    await create.mutateAsync(
      isQuestion
        ? { kind, summary, text, isProcedural, ...signature }
        : { kind, text, ...signature },
    );
    if (draft) deleteDraft.mutate(draft.id);
    // Where it lands in the list depends on the votes, so say that it is there.
    if (isQuestion) notify(t('topics.questions.posted'), 'success');
  };
  const keepDraft = () =>
    saveDraft.mutate(
      { id: draft?.id, value: { type: DraftType.QUESTION, refId: topic.id, summary, text } },
      {
        onSuccess: () => {
          notify(t('topics.draftSaved'), 'success');
          onDone();
        },
        onError,
      },
    );

  const isChanged = summary !== begin.summary || text !== begin.text;
  const leave = () => (isChanged ? setIsLeaving(true) : onDone());

  return (
    <FormDialog
      title={t(
        question
          ? 'topics.questions.edit'
          : isProcedural
            ? 'topics.procedural.ask'
            : `topics.live.write.${kind}`,
      )}
      {...(isProcedural && { description: t('topics.procedural.hint') })}
      submitLabel={
        question ? (
          t('common.save')
        ) : (
          <>
            {t(`topics.live.post.${kind}`)}
            <Send className="size-4" aria-hidden="true" />
          </>
        )
      }
      extraAction={
        isQuestion &&
        !question &&
        !isProcedural && (
          <Button
            variant="outline"
            disabled={saveDraft.isPending || (!summary.trim() && !text.trim())}
            onClick={keepDraft}
          >
            {t('topics.saveDraft')}
          </Button>
        )
      }
      submitVariant={isQuestion ? 'default' : 'appreciation'}
      onSubmit={submit}
      onClose={onDone}
      onCancel={leave}
    >
      {isQuestion && (
        <div className="space-y-2">
          <Label htmlFor="post-summary">{t('topics.questions.summary')}</Label>
          <Input
            id="post-summary"
            autoFocus
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            required
            maxLength={MAX_SUMMARY_LENGTH}
            aria-describedby="post-summary-left"
          />
          <p id="post-summary-left" className="text-sm text-muted-foreground empty:hidden">
            {summary && t('topics.charactersLeft', { count: MAX_SUMMARY_LENGTH - summary.length })}
          </p>
          {!question && !isProcedural && <SimilarQuestions topicId={topic.id} text={summary} />}
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="post-text">
          {t(isQuestion ? 'topics.questions.text' : 'topics.live.appreciationText')}
        </Label>
        <Textarea
          id="post-text"
          autoFocus={!isQuestion}
          className="min-h-24"
          value={text}
          onChange={(event) => setText(event.target.value)}
          required={!isQuestion}
          maxLength={isQuestion ? 10_000 : 500}
        />
      </div>
      <div>
        {canBeAnonymous ? (
          <div className="flex min-h-9 items-center gap-3">
            <Switch id="post-anonymous" checked={anonymous} onCheckedChange={setAnonymous} />
            <Label htmlFor="post-anonymous" className="font-normal">
              {t('topics.live.anonymous')}
            </Label>
          </div>
        ) : (
          <p className="text-sm">{t('topics.live.signedHint')}</p>
        )}
        {canBeAnonymous && anonymous && (
          <p className="text-sm text-muted-foreground">{t('topics.live.anonymousHint')}</p>
        )}
      </div>
      <ConfirmDialog
        open={isLeaving}
        title={t('topics.live.leaveTitle')}
        confirmLabel={t('topics.live.leave')}
        destructive
        onClose={() => setIsLeaving(false)}
        onConfirm={async () => onDone()}
      />
    </FormDialog>
  );
}
