import { LiveMessageType, MAX_SUMMARY_LENGTH, type TopicDto } from '@ga-app/shared';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { SimilarQuestions } from '../components/SimilarQuestions';
import { canPostAnonymously } from '../domain/messages';
import { usePostMessage } from '../queries';

/** To ask a question or say thank you. What somebody wrote is not lost by accident. */
export function MessageForm({
  topic,
  type,
  onDone,
}: {
  topic: TopicDto;
  type: LiveMessageType;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [summary, setSummary] = useState('');
  const [text, setText] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const post = usePostMessage(topic.id);
  const isQuestion = type === LiveMessageType.QUESTION;
  const canBeAnonymous = canPostAnonymously(topic, type);

  const submit = () => {
    const signature = { anonymous: canBeAnonymous && anonymous };
    return post.mutateAsync(
      isQuestion ? { type, summary, text, ...signature } : { type, text, ...signature },
    );
  };

  const leave = () => (summary || text ? setIsLeaving(true) : onDone());

  return (
    <FormDialog
      title={t(`topics.live.write.${type}`)}
      submitLabel={
        <>
          {t(`topics.live.post.${type}`)}
          <Send className="size-4" aria-hidden="true" />
        </>
      }
      submitVariant={isQuestion ? 'default' : 'appreciation'}
      onSubmit={submit}
      onClose={onDone}
      onCancel={leave}
    >
      {isQuestion && (
        <div className="space-y-2">
          <Label htmlFor="message-summary">{t('topics.questions.summary')}</Label>
          <Input
            id="message-summary"
            autoFocus
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            required
            maxLength={MAX_SUMMARY_LENGTH}
          />
          <SimilarQuestions topicId={topic.id} text={summary} />
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="message-text">
          {t(isQuestion ? 'topics.questions.text' : 'topics.live.appreciationText')}
        </Label>
        <Textarea
          id="message-text"
          autoFocus={!isQuestion}
          className="min-h-24"
          value={text}
          onChange={(event) => setText(event.target.value)}
          required={!isQuestion}
          maxLength={isQuestion ? 2_000 : 500}
        />
      </div>
      <div>
        {canBeAnonymous ? (
          <div className="flex min-h-9 items-center gap-3">
            <Switch id="message-anonymous" checked={anonymous} onCheckedChange={setAnonymous} />
            <Label htmlFor="message-anonymous" className="font-normal">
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
