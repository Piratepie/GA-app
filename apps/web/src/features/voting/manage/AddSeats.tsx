import type { VotingSessionDto } from '@ga-app/shared';
import { MAX_TICKET_WEIGHT } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, buttonVariants } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Field } from '@/components/ui/field';
import { SelectField, SwitchField } from '@/components/ui/fields';
import { FileButton } from '@/components/ui/file-button';
import { Input } from '@/components/ui/input';
import { TabSet } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { apiUrl } from '@/lib/basePath';
import { useAttempt } from '@/lib/useAttempt';
import { useAddVoters, useCopyVoters, useImportVoters, useVotingSessions } from '../queries';
import { HolderInput } from './SeatDialogs';
import { WeightsSeats } from './WeightsSeats';

/** Says how many seats were saved, or what went wrong. True when it worked. */
type Attempt = (work: () => Promise<{ count: number }>) => Promise<boolean>;

/** The ways to fill the voter list, the usual one first. */
export function AddSeats({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [tab, setTab] = useState('organisations');
  const { error, attempt } = useAttempt();
  const save: Attempt = (work) =>
    attempt(async () => {
      const { count } = await work();
      notify(t('voting.voters.saved', { count }), 'success');
    });

  return (
    <div className="space-y-4">
      <TabSet
        value={tab}
        onValueChange={setTab}
        tabs={[
          {
            id: 'organisations',
            label: t('voting.voters.organisationsTab'),
            content: <WeightsSeats session={session} />,
          },
          {
            id: 'manual',
            label: t('voting.voters.manualTab'),
            keepMounted: true,
            content: <SeatForm session={session} attempt={save} />,
          },
          {
            id: 'import',
            label: t('voting.voters.importTab'),
            keepMounted: true,
            content: <ImportSeats sessionId={session.id} attempt={save} />,
          },
          {
            id: 'copy',
            label: t('voting.voters.copyTab'),
            keepMounted: true,
            content: <CopySeats sessionId={session.id} attempt={save} />,
          },
        ]}
      />
      <ErrorAlert error={error} />
    </div>
  );
}

function SeatForm({ session, attempt }: { session: VotingSessionDto; attempt: Attempt }) {
  const { t } = useTranslation();
  const addVoters = useAddVoters(session.id);
  const [isGuest, setIsGuest] = useState(false);
  const [holder, setHolder] = useState('');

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
    <form className="grid items-end gap-3 sm:grid-cols-2" onSubmit={(event) => void addSeat(event)}>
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
      <SwitchField
        id="seat-guest"
        label={t('voting.voters.isGuest')}
        className="sm:col-span-2"
        checked={isGuest}
        onCheckedChange={setIsGuest}
      />
      <div className="sm:col-span-2">
        <Button type="submit" disabled={addVoters.isPending}>
          {t('voting.voters.add')}
        </Button>
      </div>
    </form>
  );
}

interface FillProps {
  sessionId: string;
  attempt: Attempt;
}

/** From a spreadsheet, for which there is an empty example. */
function ImportSeats({ sessionId, attempt }: FillProps) {
  const { t } = useTranslation();
  const importVoters = useImportVoters(sessionId);
  return (
    <div className="flex flex-wrap gap-2">
      <FileButton
        inputLabel={t('voting.voters.import')}
        accept=".xlsx,.csv"
        disabled={importVoters.isPending}
        onChoose={([file]) => void attempt(() => importVoters.mutateAsync(file))}
      >
        {t('voting.voters.import')}
      </FileButton>
      <a
        className={buttonVariants({ variant: 'outline' })}
        href={apiUrl(`/voting-sessions/${sessionId}/voters/template`)}
        download
      >
        {t('voting.voters.template')}
      </a>
    </div>
  );
}

function CopySeats({ sessionId, attempt }: FillProps) {
  const { t } = useTranslation();
  const copyVoters = useCopyVoters(sessionId);
  const { data } = useVotingSessions({ archived: false, eventId: '' });
  const [copyFrom, setCopyFrom] = useState('');
  const others = data?.sessions.filter((other) => other.canManage && other.id !== sessionId) ?? [];
  return (
    <div className="space-y-3">
      <SelectField
        id="copy-source"
        label={t('voting.voters.copyFrom')}
        value={copyFrom}
        options={[{ id: '', name: t('voting.voters.chooseSession') }, ...others]}
        onChange={setCopyFrom}
      />
      <Button
        disabled={!copyFrom || copyVoters.isPending}
        onClick={() => void attempt(() => copyVoters.mutateAsync(copyFrom))}
      >
        {t('voting.voters.copy')}
      </Button>
    </div>
  );
}
