import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { usePickStartingOrganisation } from './api';

export function PickAgainDialog({
  eventId,
  replacesPickId,
  onClose,
}: {
  eventId: string;
  replacesPickId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const pick = usePickStartingOrganisation(eventId);
  const [reason, setReason] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    pick.mutate({ replacesPickId, reason }, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !pick.isPending && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{t('startingCountry.againTitle')}</DialogTitle>
        <DialogDescription>{t('startingCountry.againText')}</DialogDescription>
        <form onSubmit={submit} className="mt-4 space-y-4">
          <Field id="pick-reason" label={t('startingCountry.reason')}>
            <Input
              id="pick-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={300}
              required
            />
          </Field>
          {pick.error && <Alert variant="error">{errorMessage(pick.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={pick.isPending} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={pick.isPending || !reason.trim()}>
              {t('startingCountry.again')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
