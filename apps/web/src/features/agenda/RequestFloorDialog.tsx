import { SPEAKER_CONTEXT_MAX, SPEAKER_TITLE_MAX } from '@ga-app/shared';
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

/** Joining the speakers' list. Only the title is required, to keep it quick on a phone. */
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
  const [title, setTitle] = useState('');
  const [context, setContext] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    change.mutate(
      { action: 'requestFloor', input: { itemId: askedItemId, title, context } },
      { onSuccess: onClose, onError: setError },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('agenda.askFloor')}</DialogTitle>
        <DialogDescription>{t('agenda.askIntro')}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={submit}>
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
            <Button type="submit" disabled={change.isPending || !title.trim()}>
              {t('agenda.joinList')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
