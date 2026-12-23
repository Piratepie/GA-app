import { toStreamPlayer } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useChangeAgenda } from './api';

export function LiveStreamDialog({
  eventId,
  streamUrl,
  onClose,
}: {
  eventId: string;
  streamUrl: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const [address, setAddress] = useState(streamUrl ?? '');
  const player = toStreamPlayer(address.trim());

  const save = (event: FormEvent) => {
    event.preventDefault();
    change.mutate(
      { action: 'settings', input: { streamUrl: address.trim() || null } },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('stream.title')}</DialogTitle>
        <form className="mt-4 space-y-4" onSubmit={save}>
          <Field id="stream-url" label={t('stream.address')} hint={t('stream.addressHint')}>
            <Input
              id="stream-url"
              type="url"
              pattern="https://.*"
              title={t('stream.addressRule')}
              placeholder="https://"
              maxLength={500}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
          </Field>
          <p aria-live="polite" className="text-sm">
            {address.trim() &&
              (player
                ? t('stream.playsInside', { provider: player.provider })
                : t('stream.opensOutside'))}
          </p>
          <Alert variant="info">{t('stream.notEnough')}</Alert>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={change.isPending}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
