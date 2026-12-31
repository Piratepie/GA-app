import { MAX_TICKET_WEIGHT, type SeatListDto } from '@ga-app/shared';
import { Download } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, buttonVariants } from '@/components/ui/button';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Field } from '@/components/ui/field';
import { SelectField, SwitchField } from '@/components/ui/fields';
import { FileButton } from '@/components/ui/file-button';
import { Input } from '@/components/ui/input';
import { TabSet } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { apiUrl } from '@/lib/basePath';
import { useAttempt } from '@/lib/useAttempt';
import { useEventOptions } from '@/lib/useEventOptions';
import { useAddVoters, useCopyVoters, useImportVoters } from '../queries';
import { OrganisationSeats } from './OrganisationSeats';
import { HolderInput } from './SeatDialogs';

/** Says how many seats were saved, or what went wrong. True when it worked. */
type Attempt = (work: () => Promise<SeatListDto>) => Promise<boolean>;

/** The button that adds voters to a list. */
export function AddSeats({ list }: { list: SeatListDto }) {
  const { t } = useTranslation();
  return (
    <DetailDialog
      title={t('voting.voters.addSection')}
      variant={list.seats.length === 0 ? 'default' : 'outline'}
    >
      <WaysToAdd list={list} />
    </DetailDialog>
  );
}

/** The usual way first. */
function WaysToAdd({ list }: { list: SeatListDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [tab, setTab] = useState(list.isOfEvent ? 'organisations' : 'manual');
  const { error, attempt } = useAttempt();
  const save: Attempt = (work) =>
    attempt(async () => {
      const { seats } = await work();
      notify(t('voting.voters.saved', { count: seats.length }), 'success');
    });

  return (
    <div className="space-y-4">
      <TabSet
        value={tab}
        onValueChange={setTab}
        tabs={[
          ...(list.isOfEvent
            ? [
                {
                  id: 'organisations',
                  label: t('voting.voters.organisationsTab'),
                  content: <OrganisationSeats list={list} />,
                },
              ]
            : []),
          {
            id: 'manual',
            label: t('voting.voters.manualTab'),
            keepMounted: true,
            content: <SeatForm list={list} attempt={save} />,
          },
          {
            id: 'import',
            label: t('voting.voters.importTab'),
            keepMounted: true,
            content: <ImportSeats listId={list.id} attempt={save} />,
          },
          {
            id: 'copy',
            label: t('voting.voters.copyTab'),
            keepMounted: true,
            content: <CopySeats listId={list.id} attempt={save} />,
          },
        ]}
      />
      <ErrorAlert error={error} />
    </div>
  );
}

function SeatForm({ list, attempt }: { list: SeatListDto; attempt: Attempt }) {
  const { t } = useTranslation();
  const addVoters = useAddVoters(list.id);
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
      {list.isWeighted && (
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
  listId: string;
  attempt: Attempt;
}

/** From a spreadsheet, for which there is an empty example. */
function ImportSeats({ listId, attempt }: FillProps) {
  const { t } = useTranslation();
  const importVoters = useImportVoters(listId);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t('voting.voters.importHint')}</p>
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
          href={apiUrl('/seat-lists/template')}
          download
        >
          <Download className="size-4" aria-hidden="true" />
          {t('voting.voters.template')}
        </a>
      </div>
    </div>
  );
}

function CopySeats({ listId, attempt }: FillProps) {
  const { t } = useTranslation();
  const copyVoters = useCopyVoters(listId);
  const [copyFrom, setCopyFrom] = useState('');
  const events = useEventOptions().filter(({ id }) => id !== listId);
  return (
    <div className="space-y-3">
      <SelectField
        id="copy-source"
        label={t('voting.voters.copyFrom')}
        value={copyFrom}
        options={[{ id: '', name: t('voting.voters.chooseEvent') }, ...events]}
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
