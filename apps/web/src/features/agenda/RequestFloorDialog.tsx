import {
  SPEAKER_CONTEXT_MAX,
  SPEAKER_TITLE_MAX,
  type SpeakerKind,
  SpeakerKindSchema,
} from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useErrorMessage } from '@/lib/useErrorMessage';
import type { useChangeAgenda } from './api';

/** Joining the speakers' list. Only the kind and the title are required, to keep it quick on a phone. */
export function RequestFloorDialog({
  itemId,
  change,
  onClose,
}: {
  itemId: string | null;
  change: ReturnType<typeof useChangeAgenda>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  // Of the moment this opened, because the chair can move on while somebody writes.
  const [askedItemId] = useState(itemId ?? undefined);
  const [error, setError] = useState<Error | null>(null);
  const [kind, setKind] = useState<SpeakerKind | null>(null);
  const [title, setTitle] = useState('');
  const [context, setContext] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!kind) return;
    setError(null);
    change.mutate(
      { action: 'requestFloor', input: { itemId: askedItemId, kind, title, context } },
      { onSuccess: onClose, onError: setError },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('agenda.askFloor')}</DialogTitle>
        <DialogDescription>{t('agenda.askIntro')}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">{t('agenda.kind')}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {SpeakerKindSchema.options.map((option) => (
                <label
                  key={option}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-input-border px-3 py-2 has-checked:border-primary has-checked:bg-surface"
                >
                  <input
                    type="radio"
                    name="speaker-kind"
                    className="h-4 w-4 shrink-0"
                    value={option}
                    checked={kind === option}
                    required
                    onChange={() => setKind(option)}
                  />
                  {t(`agenda.kindChoices.${option}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <Field id="floor-title" label={t('agenda.subject')} hint={t('agenda.subjectHint')}>
            <Input
              id="floor-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={SPEAKER_TITLE_MAX}
              required
            />
          </Field>
          <Field id="floor-context" label={t('agenda.context')} hint={t('agenda.contextHint')}>
            <Textarea
              id="floor-context"
              value={context}
              onChange={(event) => setContext(event.target.value)}
              maxLength={SPEAKER_CONTEXT_MAX}
            />
          </Field>
          {error && <Alert variant="error">{errorMessage(error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={change.isPending || !kind || !title.trim()}>
              {t('agenda.joinList')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
