import type { DelegationDto, DelegationListDto, UserSummaryDto } from '@ga-app/shared';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PersonSearch } from '@/components/PersonSearch';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { SelectField, toOptions } from '@/components/ui/fields';
import { Input } from '@/components/ui/input';

/** Who votes for the organisation. */
export const Way = {
  Delegate: 'DELEGATE',
  Organisation: 'ORGANISATION',
  Person: 'PERSON',
} as const;

export type Way = (typeof Way)[keyof typeof Way];

const WAYS = Object.values(Way);

export function formOf(current: DelegationDto | undefined) {
  return {
    way: wayOf(current),
    delegates: current?.delegates ?? [],
    voterId: current?.votingDelegate?.id ?? '',
    holderId: current?.proxyOrganisation?.id ?? '',
    person: current?.proxyPerson ?? null,
  };
}

export type RegistrationValues = ReturnType<typeof formOf>;

/** Who votes, and the delegates. Every answer stays when somebody looks at another way. */
export function RegistrationFields({
  data,
  organisationId,
  form,
  change,
}: {
  data: DelegationListDto;
  organisationId: string;
  form: RegistrationValues;
  change: (patch: Partial<RegistrationValues>) => void;
}) {
  const { t } = useTranslation();
  const { way, delegates, voterId, holderId, person } = form;
  return (
    <div className="space-y-5">
      <div className="grid gap-4">
        <SelectField
          id="delegation-way"
          label={t('delegations.form.way')}
          value={way}
          options={toOptions(WAYS, (option) => t(`delegations.ways.${option}`))}
          onChange={(chosen) => change({ way: chosen })}
        />

        {way === Way.Organisation && (
          <HolderField
            data={data}
            exceptId={organisationId}
            value={holderId}
            onChange={(chosen) => change({ holderId: chosen })}
          />
        )}
        {way === Way.Person && (
          <PersonField
            max={data.maxProxies}
            person={person}
            onChange={(chosen) => change({ person: chosen })}
          />
        )}
      </div>

      <Delegates
        delegates={delegates}
        max={data.maxDelegates}
        onChange={(next) =>
          change({
            delegates: next,
            // The first one is most often the only one, so that saves a step.
            ...(!next.some(({ id }) => id === voterId) && { voterId: next[0]?.id ?? '' }),
          })
        }
      />
      {way === Way.Delegate && delegates.length > 0 && (
        <SelectField
          id="delegation-voter"
          label={t('delegations.form.votingDelegate')}
          hint={t('delegations.form.votingDelegateHint')}
          value={voterId}
          options={delegates}
          onChange={(chosen) => change({ voterId: chosen })}
        />
      )}
    </div>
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
    <fieldset className="min-w-0 space-y-3">
      <legend className="mb-2 text-sm font-semibold">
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
    <ul>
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
  if (current?.proxyOrganisation) return Way.Organisation;
  return current?.proxyPerson ? Way.Person : Way.Delegate;
}

export function LetterField({
  letter,
  canSign,
  onChange,
}: {
  /** The one that was uploaded before. */
  letter: DelegationDto['document'];
  /** Signing in the app is the other way to prove it. */
  canSign: boolean;
  onChange: (file: File | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <Field
      id="delegation-letter"
      label={t('delegations.form.letterOptional')}
      hint={
        letter
          ? t('delegations.form.keepsLetter', { name: letter.name })
          : t(canSign ? 'delegations.form.letterOrSign' : 'delegations.form.letterHint')
      }
    >
      <Input
        id="delegation-letter"
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
        onChange={(event) => onChange(event.target.files?.[0] ?? null)}
      />
    </Field>
  );
}

/** Another organisation that votes for this one. */
function HolderField({
  data,
  exceptId,
  value,
  onChange,
}: {
  data: DelegationListDto;
  exceptId: string;
  value: string;
  onChange: (organisationId: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <SelectField
      id="delegation-holder"
      label={t('delegations.form.holder')}
      hint={t('delegations.form.holderHint', { count: data.maxProxies })}
      required
      value={value}
      options={[
        { id: '', name: t('delegations.form.choose') },
        ...data.organisations.filter((entry) => entry.id !== exceptId),
      ]}
      onChange={onChange}
    />
  );
}

/** Somebody who is no delegate and votes for this organisation. */
function PersonField({
  max,
  person,
  onChange,
}: {
  max: number;
  person: DelegationDto['proxyPerson'];
  onChange: (person: DelegationDto['proxyPerson']) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <PersonSearch
        id="delegation-person"
        label={t('delegations.form.person')}
        hint={t('delegations.form.personHint', { count: max })}
        path="/delegations/people"
        selected={person}
        onSelect={onChange}
      />
      {person && <Chosen people={[person]} onRemove={() => onChange(null)} />}
    </div>
  );
}
