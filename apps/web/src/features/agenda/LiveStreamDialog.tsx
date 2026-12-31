import { toStreamPlayer } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { TextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { useChangeAgenda } from './queries';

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

  const save = () =>
    change.mutateAsync({ action: 'settings', input: { streamUrl: address.trim() || null } });

  return (
    <FormDialog
      title={t('stream.title')}
      submitLabel={t('common.save')}
      onSubmit={save}
      onClose={onClose}
    >
      <TextField
        id="stream-url"
        label={t('stream.address')}
        hint={t('stream.addressHint')}
        type="url"
        pattern="https://.*"
        title={t('stream.addressRule')}
        placeholder="https://"
        maxLength={500}
        value={address}
        onChange={setAddress}
      />
      <p aria-live="polite" className="text-sm">
        {address.trim() &&
          (player
            ? t('stream.playsInside', { provider: player.provider })
            : t('stream.opensOutside'))}
      </p>
      <Alert variant="info">{t('stream.notEnough')}</Alert>
    </FormDialog>
  );
}
