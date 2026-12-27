import type { GuestCodeDto, VotingSessionDto, VotingTicketDto } from '@ga-app/shared';
import { formatUserOrigin, MAX_TICKET_WEIGHT } from '@ga-app/shared';
import { QRCodeSVG } from 'qrcode.react';
import { type FormEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { apiUrl } from '@/lib/basePath';
import { formatDateTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/useErrorMessage';
import {
  useAddVoters,
  useCopyVoters,
  useCreateGuestCode,
  useHolderCandidates,
  useImportVoters,
  useReassignTicket,
  useRemoveVoter,
  useTicketHistory,
  useVotingSessions,
} from '../api';
import { sessionRights } from '../permissions';
import { RegisteredVoters } from './RegisteredVoters';
import { WeightsSeats } from './WeightsSeats';

const linkButton = buttonVariants({ variant: 'outline', size: 'sm', className: 'min-h-11' });

export function VotersTab({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  // Decided once, so that the form stays open while somebody adds one seat after another.
  const [startsOpen] = useState(session.tickets.length === 0);
  const isLocked = session.startsAt !== null || session.resultsPublished;
  const { canSetUp, canChangeSeats, canExportVoters } = sessionRights(session);
  const isFinished = session.status === 'ENDED' || session.status === 'PUBLISHED';
  const query = search.trim().toLowerCase();
  const tickets = session.tickets.filter((ticket) =>
    [ticket.label, ticket.voterIdentifier, ticket.holderUserId, ticket.holderName]
      .join(' ')
      .toLowerCase()
      .includes(query),
  );

  return (
    <div className="space-y-4">
      {isLocked ? (
        <Alert variant="info">{t('voting.manage.locked')}</Alert>
      ) : (
        canSetUp && (
          <Card className="space-y-4 p-5">
            <WeightsSeats session={session} />
            <details open={startsOpen}>
              <summary className="flex min-h-11 cursor-pointer items-center font-medium">
                {t('voting.voters.addSection')}
              </summary>
              <AddSeats session={session} />
            </details>
          </Card>
        )
      )}
      {canChangeSeats && !isFinished && session.eventId && <RegisteredVoters session={session} />}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="w-full sm:w-72">
            <Field id="seat-search" label={t('voting.voters.search')}>
              <Input
                id="seat-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </Field>
          </div>
          {canExportVoters && (
            <a
              className={linkButton}
              href={apiUrl(`/voting-sessions/${session.id}/voters/export`)}
              download
            >
              {t('voting.voters.export')}
            </a>
          )}
        </div>
        {tickets.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t('common.noResults')}</p>
        ) : (
          <ul className="divide-y divide-border">
            {tickets.map((ticket) => (
              <SeatRow key={ticket.id} session={session} ticket={ticket} isLocked={isLocked} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function AddSeats({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const addVoters = useAddVoters(session.id);
  const importVoters = useImportVoters(session.id);
  const copyVoters = useCopyVoters(session.id);
  const sessions = useVotingSessions({ archived: false, eventId: '' });
  const fileInput = useRef<HTMLInputElement>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [holder, setHolder] = useState('');
  const [copyFrom, setCopyFrom] = useState('');
  const [error, setError] = useState<string | null>(null);

  const attempt = async (work: () => Promise<{ count: number }>) => {
    setError(null);
    try {
      const { count } = await work();
      notify(t('voting.voters.saved', { count }), 'success');
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    }
  };

  const addSeat = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const added = await attempt(() =>
      addVoters.mutateAsync([
        {
          voterIdentifier: text('voterIdentifier'),
          label: text('label'),
          weight: Number(text('weight') || 1),
          holderUserId: isGuest ? null : holder.trim() || null,
          holderEmail: text('holderEmail') || null,
          isGuest,
        },
      ]),
    );
    if (added) {
      form.reset();
      setHolder('');
    }
  };

  return (
    <div className="mt-4 space-y-5">
      <form
        className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3"
        onSubmit={(event) => void addSeat(event)}
      >
        <Field id="seat-id" label={t('voting.voters.identifier')}>
          <Input id="seat-id" name="voterIdentifier" required maxLength={140} />
        </Field>
        <Field id="seat-label" label={t('voting.voters.label')}>
          <Input id="seat-label" name="label" required maxLength={200} />
        </Field>
        {session.isWeighted && (
          <Field id="seat-weight" label={t('voting.voters.weight')}>
            <Input
              id="seat-weight"
              name="weight"
              type="number"
              min={1}
              max={MAX_TICKET_WEIGHT}
              defaultValue={1}
            />
          </Field>
        )}
        {!isGuest && (
          <HolderInput
            id="seat-holder"
            sessionId={session.id}
            label={t('voting.voters.holder')}
            value={holder}
            onChange={setHolder}
          />
        )}
        <Field id="seat-email" label={t('voting.voters.email')}>
          <Input id="seat-email" name="holderEmail" type="email" />
        </Field>
        <div className="flex min-h-11 items-center gap-3">
          <Switch id="seat-guest" checked={isGuest} onCheckedChange={setIsGuest} />
          <Label htmlFor="seat-guest">{t('voting.voters.isGuest')}</Label>
        </div>
        <Button type="submit" disabled={addVoters.isPending}>
          {t('voting.voters.add')}
        </Button>
      </form>

      <div className="flex flex-wrap items-end gap-2 border-t border-border pt-4">
        <input
          ref={fileInput}
          type="file"
          accept=".xlsx,.csv"
          className="hidden"
          aria-label={t('voting.voters.import')}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void attempt(() => importVoters.mutateAsync(file));
          }}
        />
        <Button
          variant="outline"
          size="sm"
          className="min-h-11"
          disabled={importVoters.isPending}
          onClick={() => fileInput.current?.click()}
        >
          {t('voting.voters.import')}
        </Button>
        <a
          className={linkButton}
          href={apiUrl(`/voting-sessions/${session.id}/voters/template`)}
          download
        >
          {t('voting.voters.template')}
        </a>
        <div className="w-full sm:w-64">
          <Field id="copy-source" label={t('voting.voters.copyFrom')}>
            <Select
              id="copy-source"
              value={copyFrom}
              onChange={(event) => setCopyFrom(event.target.value)}
            >
              <option value="">{t('voting.voters.chooseSession')}</option>
              {sessions.data?.sessions
                .filter((other) => other.canManage && other.id !== session.id)
                .map((other) => (
                  <option key={other.id} value={other.id}>
                    {other.name}
                  </option>
                ))}
            </Select>
          </Field>
        </div>
        <Button
          variant="outline"
          disabled={!copyFrom || copyVoters.isPending}
          onClick={() => void attempt(() => copyVoters.mutateAsync(copyFrom))}
        >
          {t('voting.voters.copy')}
        </Button>
      </div>
      {error && <Alert variant="error">{error}</Alert>}
    </div>
  );
}

function HolderInput({
  id,
  sessionId,
  label,
  value,
  onChange,
}: {
  id: string;
  sessionId: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const candidates = useHolderCandidates(sessionId, value);
  return (
    <Field id={id} label={label}>
      <Input
        id={id}
        list={`${id}-options`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
      />
      <datalist id={`${id}-options`}>
        {candidates.data?.users.map((user) => (
          <option key={user.id} value={user.id}>
            {[user.name, formatUserOrigin(user, 'both')].filter(Boolean).join(', ')}
          </option>
        ))}
      </datalist>
    </Field>
  );
}

type SeatDialog = 'reassign' | 'history' | 'guest-code' | 'remove';

function SeatRow({
  session,
  ticket,
  isLocked,
}: {
  session: VotingSessionDto;
  ticket: VotingTicketDto;
  isLocked: boolean;
}) {
  const { t } = useTranslation();
  const removeVoter = useRemoveVoter(session.id);
  const [dialog, setDialog] = useState<SeatDialog | null>(null);
  const close = () => setDialog(null);
  const isFinished = session.status === 'ENDED' || session.status === 'PUBLISHED';
  const { canSetUp, canChangeSeats } = sessionRights(session);
  const canChangeHolder = canChangeSeats && !ticket.votedAt && !isFinished;
  const isForm = session.type === 'FORM_PUBLIC' || session.type === 'FORM_SECRET';

  const button = (name: SeatDialog, label: string) => (
    <Button
      variant="outline"
      size="sm"
      aria-label={`${label}: ${ticket.label}`}
      onClick={() => setDialog(name)}
    >
      {label}
    </Button>
  );

  return (
    <li className="flex flex-col gap-2 py-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <p className="font-medium break-words text-foreground">
          {ticket.label}
          {session.isWeighted && (
            <span className="font-normal text-muted-foreground">
              {' '}
              ({t('voting.weight', { count: ticket.weight })})
            </span>
          )}
        </p>
        <p className="text-sm break-words text-muted-foreground">
          {ticket.isGuest
            ? t('voting.voters.guestSeat')
            : ticket.holderUserId
              ? `${ticket.holderName ?? ''} (${ticket.holderUserId})`
              : (ticket.holderEmail ?? t('voting.voters.noHolder'))}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {isForm && session.startsAt && (
          <Badge variant={ticket.votedAt ? 'success' : 'outline'}>
            {t(`voting.ticketStatus.${ticket.status}`)}
          </Badge>
        )}
        {isForm &&
          ticket.isGuest &&
          canChangeHolder &&
          button('guest-code', t('voting.voters.guestCode'))}
        {canChangeHolder && button('reassign', t('voting.voters.reassign'))}
        {button('history', t('voting.voters.history'))}
        {canSetUp && !isLocked && button('remove', t('voting.voters.remove'))}
      </div>

      {dialog === 'reassign' && (
        <ReassignDialog sessionId={session.id} ticket={ticket} onClose={close} />
      )}
      {dialog === 'history' && (
        <HistoryDialog sessionId={session.id} ticket={ticket} onClose={close} />
      )}
      {dialog === 'guest-code' && (
        <GuestCodeDialog sessionId={session.id} ticket={ticket} onClose={close} />
      )}
      <ConfirmDialog
        open={dialog === 'remove'}
        title={t('voting.voters.removeTitle')}
        description={t('voting.voters.removeText', { seat: ticket.label })}
        confirmLabel={t('voting.voters.remove')}
        destructive
        onConfirm={() => removeVoter.mutateAsync(ticket.id)}
        onClose={close}
      />
    </li>
  );
}

interface SeatDialogProps {
  sessionId: string;
  ticket: VotingTicketDto;
  onClose: () => void;
}

function ReassignDialog({ sessionId, ticket, onClose }: SeatDialogProps) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const reassign = useReassignTicket(sessionId);
  const [holder, setHolder] = useState('');
  const [reason, setReason] = useState('');

  const save = (event: FormEvent) => {
    event.preventDefault();
    reassign.mutate(
      { ticketId: ticket.id, newHolderUserId: holder.trim(), reason },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{t('voting.voters.reassignTitle', { seat: ticket.label })}</DialogTitle>
        <DialogDescription>{t('voting.voters.reassignText')}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={save}>
          <HolderInput
            id="reassign-holder"
            sessionId={sessionId}
            label={t('voting.voters.newHolder')}
            value={holder}
            onChange={setHolder}
          />
          <Field id="reassign-reason" label={t('voting.voters.reason')}>
            <Input
              id="reassign-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
            />
          </Field>
          {reassign.error && <Alert variant="error">{errorMessage(reassign.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={!holder.trim() || reassign.isPending}>
              {t('voting.voters.reassign')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function HistoryDialog({ sessionId, ticket, onClose }: SeatDialogProps) {
  const { t } = useTranslation();
  const history = useTicketHistory(sessionId, ticket.id);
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
          <ol className="mt-4 divide-y divide-border text-sm">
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

function GuestCodeDialog({ sessionId, ticket, onClose }: SeatDialogProps) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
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
        {createCode.error && (
          <Alert variant="error" className="mt-4">
            {errorMessage(createCode.error)}
          </Alert>
        )}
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
