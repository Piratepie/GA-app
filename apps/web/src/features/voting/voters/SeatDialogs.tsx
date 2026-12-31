import type { GuestCodeDto, VotingTicketDto } from '@ga-app/shared';
import { formatUserOrigin } from '@ga-app/shared';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Field } from '@/components/ui/field';
import { TextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { NotLoaded } from '@/components/ui/not-loaded';
import { SuggestInput } from '@/components/ui/suggest-input';
import { useToast } from '@/components/ui/toast';
import { formatDateTime } from '@/lib/dates';
import { holderName, lacksHolder } from '../domain/seats';
import {
  useCreateGuestCode,
  useHolderCandidates,
  useReassignSeat,
  useSeatHistory,
} from '../queries';

export function HolderInput({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const candidates = useHolderCandidates(value);
  return (
    <Field id={id} label={label}>
      <SuggestInput
        id={id}
        value={value}
        onChange={onChange}
        suggestions={(candidates.data?.users ?? []).map((user) => ({
          value: user.id,
          label: [user.name, formatUserOrigin(user, 'both')].filter(Boolean).join(', '),
        }))}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
      />
    </Field>
  );
}

interface SeatDialogProps {
  /** The list of the seat. */
  listId: string;
  ticket: VotingTicketDto;
  onClose: () => void;
}

export function ReassignDialog({ listId, ticket, onClose }: SeatDialogProps) {
  const { t } = useTranslation();
  const reassign = useReassignSeat(listId);
  const [holder, setHolder] = useState('');
  const [reason, setReason] = useState('');

  const save = () =>
    reassign.mutateAsync({ ticketId: ticket.id, newHolderUserId: holder.trim(), reason });

  return (
    <FormDialog
      title={t('voting.voters.reassignTitle', { seat: ticket.label })}
      description={
        lacksHolder(ticket)
          ? undefined
          : t('voting.voters.reassignText', { name: holderName(ticket) ?? ticket.label })
      }
      className="max-w-md"
      submitLabel={t('common.save')}
      disabled={!holder.trim()}
      onSubmit={save}
      onClose={onClose}
    >
      <HolderInput
        id="reassign-holder"
        label={t('voting.voters.newHolder')}
        value={holder}
        onChange={setHolder}
      />
      <TextField
        id="reassign-reason"
        label={t('voting.voters.reason')}
        value={reason}
        onChange={setReason}
        maxLength={500}
      />
    </FormDialog>
  );
}

export function HistoryDialog({ listId, ticket, onClose }: SeatDialogProps) {
  const { t } = useTranslation();
  const history = useSeatHistory(listId, ticket.id);
  const changes = history.data?.changes;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('voting.voters.historyTitle', { seat: ticket.label })}</DialogTitle>
        {!changes ? (
          <div className="mt-4">
            <NotLoaded error={history.error} className="h-16" />
          </div>
        ) : changes.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">{t('voting.voters.noHistory')}</p>
        ) : (
          <ol className="mt-4 text-sm">
            {changes.map((change) => (
              <li key={change.changedAt} className="py-2">
                <p className="font-medium text-foreground">
                  {t('voting.voters.historyEntry', {
                    from: change.previousHolderUserId ?? t('voting.voters.nobody'),
                    to: change.newHolderUserId ?? t('voting.voters.nobody'),
                    by: change.changedByUserId,
                  })}
                </p>
                <p className="text-muted-foreground">
                  {formatDateTime(change.changedAt)}
                  {change.reason && `: ${change.reason}`}
                </p>
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** A link belongs to one vote, so it is made there and not on the list. */
export function GuestCodeDialog({
  sessionId,
  ticket,
  onClose,
}: Omit<SeatDialogProps, 'listId'> & { sessionId: string }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const createCode = useCreateGuestCode(sessionId);
  const [guestCode, setGuestCode] = useState<GuestCodeDto | null>(null);

  const create = (sendEmail: boolean) =>
    createCode.mutate({ ticketId: ticket.id, sendEmail }, { onSuccess: setGuestCode });
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      notify(t('voting.voters.linkCopied'), 'success');
    } catch {
      notify(t('voting.voters.copyFailed'), 'error');
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{t('voting.voters.guestCodeTitle', { seat: ticket.label })}</DialogTitle>
        <DialogDescription>
          {t(
            ticket.hasGuestCode ? 'voting.voters.guestCodeReplace' : 'voting.voters.guestCodeText',
          )}
        </DialogDescription>
        {guestCode && (
          <div className="mt-4 flex flex-col items-center gap-3">
            <QRCodeSVG
              value={guestCode.voteUrl}
              title={t('voting.voters.guestCodeTitle', { seat: ticket.label })}
              size={240}
              marginSize={2}
            />
            <p className="w-full rounded-lg bg-surface p-3 text-xs break-all">
              {guestCode.voteUrl}
            </p>
            <Button variant="outline" onClick={() => void copy(guestCode.voteUrl)}>
              {t('voting.voters.copyLink')}
            </Button>
            {guestCode.emailSent && (
              <Alert variant="success">
                {t('voting.voters.guestCodeSent', { email: ticket.holderEmail })}
              </Alert>
            )}
          </div>
        )}
        <ErrorAlert error={createCode.error} className="mt-4" />
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {ticket.holderEmail && (
            <Button variant="outline" disabled={createCode.isPending} onClick={() => create(true)}>
              {t('voting.voters.createAndEmail')}
            </Button>
          )}
          <Button disabled={createCode.isPending} onClick={() => create(false)}>
            {t('voting.voters.createCode')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
