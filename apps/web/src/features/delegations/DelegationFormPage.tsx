import type {
  DelegationDto,
  DelegationListDto,
  OrganisationRef,
  UserSummaryDto,
} from '@ga-app/shared';
import { X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { PersonSearch } from '@/components/PersonSearch';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { apiUploadAttachment } from '@/lib/api';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { useDelegations, useSaveDelegation } from './api';

const WAYS = ['DELEGATE', 'ORGANISATION', 'PERSON'] as const;
type Way = (typeof WAYS)[number];

export function DelegationFormPage() {
  const errorMessage = useErrorMessage();
  const [params] = useSearchParams();
  const eventId = params.get('event') ?? '';
  const organisationId = params.get('organisation') ?? '';
  const { data, error } = useDelegations(eventId);

  if (error && !data) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-96 w-full" />;
  const organisation = data.organisations.find((entry) => entry.id === organisationId);
  const mayEdit = data.canManage || (data.isOpen && data.ownOrganisation?.id === organisationId);
  if (!data.event || !organisation || !mayEdit) {
    return <Navigate to={`/voting/delegates?event=${eventId}`} replace />;
  }
  return <DelegationForm data={data} eventId={data.event.id} organisation={organisation} />;
}

function DelegationForm({
  data,
  eventId,
  organisation,
}: {
  data: DelegationListDto;
  eventId: string;
  organisation: OrganisationRef;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const { markChanged, markSaved } = useUnsavedGuard();
  // As it was when the form was opened. The server refuses to save over a later change.
  const [current] = useState(() =>
    data.delegations.find((entry) => entry.organisation.id === organisation.id),
  );
  const save = useSaveDelegation(eventId, organisation.id);
  const [way, setWay] = useState<Way>(() => wayOf(current));
  const [delegates, setDelegates] = useState(current?.delegates ?? []);
  const [voterId, setVoterId] = useState(current?.votingDelegate?.id ?? '');
  const [holderId, setHolderId] = useState(current?.proxyOrganisation?.id ?? '');
  const [person, setPerson] = useState(current?.proxyPerson ?? null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // A change ends a signature in the app, so only an uploaded letter can stay.
  const letter = current?.signedAt ? null : (current?.document ?? null);
  const isNextToSign = data.isDocumentRequired && !data.canManage && !file && !letter;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (way === 'DELEGATE' && !voterId) return setError(t('delegations.form.needsDelegate'));
    if (way === 'PERSON' && !person) return setError(t('delegations.form.needsPerson'));
    setSaving(true);
    setError(null);
    try {
      const documentId = file
        ? (await apiUploadAttachment(file, 'PRIVATE_ATTACHMENT')).id
        : (letter?.id ?? null);
      await save.mutateAsync({
        delegateIds: delegates.map((delegate) => delegate.id),
        votingDelegateId: way === 'DELEGATE' ? voterId : null,
        proxyOrganisationId: way === 'ORGANISATION' ? holderId : null,
        proxyUserId: way === 'PERSON' ? (person?.id ?? null) : null,
        documentId,
        updatedAt: current?.updatedAt ?? null,
      });
      markSaved();
      const sent = isNextToSign ? 'delegations.form.toSign' : 'delegations.form.sent';
      notify(t(data.canManage ? 'delegations.form.saved' : sent), 'success');
      navigate(`/voting/delegates?event=${eventId}`, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <form
      className="mx-auto max-w-3xl space-y-6"
      onInput={markChanged}
      onSubmit={(event) => void submit(event)}
    >
      <PageHeader
        title={t('delegations.form.title', { name: organisation.name })}
        intro={data.event?.name}
      />
      {current?.status === 'RETURNED' && current.reviewNote && (
        <Alert variant="warning" title={t('delegations.toChange')}>
          <p className="break-words whitespace-pre-wrap">{current.reviewNote}</p>
        </Alert>
      )}
      {current?.status === 'CONFIRMED' && !data.canManage && (
        <Alert variant="info">{t('delegations.form.checkedAgain')}</Alert>
      )}

      {current?.signedAt && <Alert variant="warning">{t('delegations.form.endsSignature')}</Alert>}

      <Field id="delegation-way" label={t('delegations.form.way')}>
        <Select
          id="delegation-way"
          value={way}
          onChange={(event) =>
            setWay(WAYS.find((option) => option === event.target.value) ?? 'DELEGATE')
          }
        >
          {WAYS.map((option) => (
            <option key={option} value={option}>
              {t(`delegations.ways.${option}`)}
            </option>
          ))}
        </Select>
      </Field>

      {way === 'ORGANISATION' && (
        <Field
          id="delegation-holder"
          label={t('delegations.form.holder')}
          hint={t('delegations.form.holderHint', { count: data.maxProxies })}
        >
          <Select
            id="delegation-holder"
            required
            value={holderId}
            onChange={(event) => setHolderId(event.target.value)}
          >
            <option value="">{t('delegations.form.choose')}</option>
            {data.organisations
              .filter((entry) => entry.id !== organisation.id)
              .map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
          </Select>
        </Field>
      )}
      {way === 'PERSON' && (
        <div className="space-y-3">
          <PersonSearch
            id="delegation-person"
            label={t('delegations.form.person')}
            hint={t('delegations.form.personHint', { count: data.maxProxies })}
            path="/delegations/people"
            selected={person}
            onSelect={setPerson}
          />
          {person && <Chosen people={[person]} onRemove={() => setPerson(null)} />}
        </div>
      )}

      <Delegates
        delegates={delegates}
        max={data.maxDelegates}
        onChange={(next) => {
          markChanged();
          setDelegates(next);
          // The first one is most often the only one, so that saves a step.
          if (!next.some((delegate) => delegate.id === voterId)) setVoterId(next[0]?.id ?? '');
        }}
      />
      {way === 'DELEGATE' && delegates.length > 0 && (
        <Field
          id="delegation-voter"
          label={t('delegations.form.votingDelegate')}
          hint={t('delegations.form.votingDelegateHint')}
        >
          <Select
            id="delegation-voter"
            value={voterId}
            onChange={(event) => setVoterId(event.target.value)}
          >
            {delegates.map((delegate) => (
              <option key={delegate.id} value={delegate.id}>
                {delegate.name}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <Field
        id="delegation-letter"
        label={t('delegations.form.letterOptional')}
        hint={
          letter
            ? t('delegations.form.keepsLetter', { name: letter.name })
            : t(isNextToSign ? 'delegations.form.letterOrSign' : 'delegations.form.letterHint')
        }
      >
        <Input
          id="delegation-letter"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </Field>
      {error && <Alert variant="error">{error}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => navigate(-1)}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={saving}>
          {data.canManage
            ? t('common.save')
            : t(isNextToSign ? 'delegations.form.next' : 'delegations.form.send')}
        </Button>
      </div>
    </form>
  );
}

function Delegates({
  delegates,
  max,
  onChange,
}: {
  delegates: UserSummaryDto[];
  max: number;
  onChange: (delegates: UserSummaryDto[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="space-y-3">
      <legend className="font-semibold">
        {t('delegations.form.delegates', { count: delegates.length, max })}
      </legend>
      <Chosen
        people={delegates}
        onRemove={(id) => onChange(delegates.filter((delegate) => delegate.id !== id))}
      />
      {delegates.length < max && (
        // A new key after each choice empties the search field for the next one.
        <PersonSearch
          key={delegates.length}
          id="delegation-delegate"
          label={t('delegations.form.addDelegate')}
          hint={t('delegations.form.addDelegateHint')}
          path="/delegations/people"
          selected={null}
          onSelect={(found) => {
            if (found && !delegates.some((delegate) => delegate.id === found.id)) {
              onChange([...delegates, found]);
            }
          }}
        />
      )}
    </fieldset>
  );
}

function Chosen({
  people,
  onRemove,
}: {
  people: UserSummaryDto[];
  onRemove: (id: string) => void;
}) {
  const { t } = useTranslation();
  if (people.length === 0) return null;
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {people.map(({ id, name, section }) => (
        <li key={id} className="flex items-center justify-between gap-2 py-1 pr-1 pl-3 text-sm">
          <span className="min-w-0 break-words">
            <span className="font-medium">{name}</span>{' '}
            <span className="text-muted-foreground">{section}</span>
          </span>
          <Button
            variant="ghost"
            aria-label={`${t('delegations.form.remove')}: ${name}`}
            onClick={() => onRemove(id)}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  );
}

function wayOf(current: DelegationDto | undefined): Way {
  if (current?.proxyOrganisation) return 'ORGANISATION';
  return current?.proxyPerson ? 'PERSON' : 'DELEGATE';
}
