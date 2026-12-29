import type { StartingOrganisationPickDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextField } from '@/components/ui/fields';
import { usePickStartingOrganisation } from './queries';

/** An event has one starting country. Replacing it takes a warning, a tick and a reason. */
export function PickAgainDialog({
  eventId,
  current,
  onClose,
}: {
  eventId: string;
  current: StartingOrganisationPickDto;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const pick = usePickStartingOrganisation(eventId);
  // Kept from when the dialog opened: nobody may replace a pick that they did not see.
  const [replaced] = useState(current);
  const [reason, setReason] = useState('');
  const [isApproved, setIsApproved] = useState(false);

  return (
    <ConfirmDialog
      open
      title={t('startingCountry.againTitle')}
      confirmLabel={t('startingCountry.again')}
      destructive
      disabled={!isApproved || !reason.trim()}
      onConfirm={() => pick.mutateAsync({ replacesPickId: replaced.id, reason })}
      onClose={onClose}
    >
      <div className="mt-4 space-y-4">
        <Alert variant="warning" title={t('startingCountry.againWarning', { name: replaced.name })}>
          {t('startingCountry.againText')}
        </Alert>
        <TextField
          id="pick-reason"
          label={t('startingCountry.reason')}
          value={reason}
          onChange={setReason}
          maxLength={300}
          required
        />
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            checked={isApproved}
            onChange={(event) => setIsApproved(event.target.checked)}
          />
          {t('startingCountry.againApprove', { name: replaced.name })}
        </label>
      </div>
    </ConfirmDialog>
  );
}
