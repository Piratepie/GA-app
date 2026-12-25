import {
  type LiveMessageType,
  LiveMessageTypeSchema,
  MAX_SUMMARY_LENGTH,
  type TopicDto,
} from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { usePostMessage } from '../api';
import { SimilarQuestions } from '../components/SimilarQuestions';

export function MessageForm({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [chosenType, setType] = useState<LiveMessageType>('QUESTION');
  const [summary, setSummary] = useState('');
  const [text, setText] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const post = usePostMessage(topic.id);

  const type = topic.appreciations ? chosenType : 'QUESTION';
  const canBeAnonymous = type === 'APPRECIATION' || !topic.mustBeSigned;

  // One short field is enough to start a question. The rest appears once somebody writes.
  const showText = type === 'APPRECIATION' || Boolean(summary || text);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const signature = { anonymous: canBeAnonymous && anonymous };
    try {
      await post.mutateAsync(
        type === 'QUESTION' ? { type, summary, text, ...signature } : { type, text, ...signature },
      );
      setSummary('');
      setText('');
    } catch {
      // Shown below through `post.error`; the text stays so it can be sent again
    }
  };

  return (
    <form className="space-y-4" onSubmit={(event) => void submit(event)}>
      {topic.appreciations && (
        <fieldset className="flex flex-wrap gap-x-6">
          <legend className="text-sm font-medium">{t('topics.live.type')}</legend>
          {LiveMessageTypeSchema.options.map((option) => (
            <label key={option} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name="message-type"
                className="h-5 w-5 accent-primary"
                checked={type === option}
                onChange={() => setType(option)}
              />
              {t(`topics.live.types.${option}`)}
            </label>
          ))}
        </fieldset>
      )}
      {type === 'QUESTION' && (
        <Field
          id="message-summary"
          label={t('topics.questions.summary')}
          hint={t('topics.charactersLeft', { count: MAX_SUMMARY_LENGTH - summary.length })}
        >
          <Input
            id="message-summary"
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            required
            maxLength={MAX_SUMMARY_LENGTH}
          />
        </Field>
      )}
      {type === 'QUESTION' && <SimilarQuestions topicId={topic.id} text={summary} />}
      {showText && (
        <Field
          id="message-text"
          label={t(type === 'QUESTION' ? 'topics.questions.text' : 'topics.live.appreciationText')}
        >
          <Textarea
            id="message-text"
            className="min-h-16"
            value={text}
            onChange={(event) => setText(event.target.value)}
            required={type === 'APPRECIATION'}
            maxLength={type === 'APPRECIATION' ? 500 : 2_000}
          />
        </Field>
      )}
      {canBeAnonymous ? (
        <div className="space-y-1">
          <div className="flex min-h-11 items-center gap-2">
            <Switch id="message-anonymous" checked={anonymous} onCheckedChange={setAnonymous} />
            <Label htmlFor="message-anonymous">{t('topics.live.anonymous')}</Label>
          </div>
          {anonymous && (
            <p className="text-xs text-muted-foreground">{t('topics.live.anonymousHint')}</p>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">{t('topics.live.signedHint')}</p>
      )}
      {post.error && <Alert variant="error">{errorMessage(post.error)}</Alert>}
      <div className="flex justify-end">
        <Button type="submit" disabled={post.isPending}>
          {t(`topics.live.post.${type}`)}
        </Button>
      </div>
    </form>
  );
}
