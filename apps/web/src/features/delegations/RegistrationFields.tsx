import type { DelegationDto, DelegationListDto, UserSummaryDto } from '@ga-app/shared';
import { Flag, Handshake, UserCheck, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PersonSearch } from '@/components/PersonSearch';
import { Button } from '@/components/ui/button';
import { choiceClass } from '@/components/ui/choice';
import { SelectField } from '@/components/ui/fields';

/** Who votes for the organisation. */
export const Way = {
  Delegate: 'DELEGATE',
  Organisation: 'ORGANISATION',
  Person: 'PERSON',
} as const;

export type Way = (typeof Way)[keyof typeof Way];

const WAYS = Object.values(Way);
const WAY_ICONS = { DELEGATE: UserCheck, ORGANISATION: Flag, PERSON: Handshake };

export function formOf(current: DelegationDto | undefined) {
  return {
    way: wayOf(current),
    delegates: current?.delegates ?? [],
    voterId: current?.votingDelegate?.id ?? '',
    holderId: current?.proxyOrganisation?.id ?? '',
    person: current?.proxyPerson ?? null,
  };
}

/** Who votes, as it is in the form now. Only the chosen way counts. */
export const voterOf = ({ way, voterId, holderId, person }: RegistrationValues) => ({
  votingDelegateId: (way === Way.Delegate && voterId) || null,
  proxyOrganisationId: (way === Way.Organisation && holderId) || null,
  proxyUserId: (way === Way.Person && person?.id) || null,
});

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
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-semibold">{t('delegations.form.way')}</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {WAYS.map((option) => {
              const Icon = WAY_ICONS[option];
              return (
                <label key={option} className={choiceClass}>
                  <input
                    type="radio"
                    name="delegation-way"
                    className="sr-only"
                    checked={way === option}
                    onChange={() => change({ way: option })}
                  />
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0">{t(`delegations.ways.${option}`)}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {way === Way.Organisation && (
          <HolderField
            data={data}
            exceptId={organisationId}
            value={holderId}
            onChange={(chosen) => change({ holderId: chosen })}
          />
        )}
        {way === Way.Person && (
          <PersonField person={person} onChange={(chosen) => change({ person: chosen })} />
        )}
      </div>

      <Delegates
        delegates={delegates}
        onChange={(next) =>
          change({
            delegates: next,
            // The first one is most often the only one, so that saves a step.
            ...(!next.some(({ id }) => id === voterId) && { voterId: next[0]?.id ?? '' }),
          })
        }
      />
      {way === Way.Delegate && delegates.length > 1 && (
        <SelectField
          id="delegation-voter"
          label={t('delegations.form.votingDelegate')}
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
  onChange,
}: {
  delegates: UserSummaryDto[];
  onChange: (delegates: UserSummaryDto[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="mb-2 text-sm font-semibold">{t('delegations.form.delegates')}</legend>
      <Chosen
        people={delegates}
        onRemove={(id) => onChange(delegates.filter((delegate) => delegate.id !== id))}
      />
      {/* A new key after each choice empties the search field for the next one. */}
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
      hint={t('delegations.form.holderHint')}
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
  person,
  onChange,
}: {
  person: DelegationDto['proxyPerson'];
  onChange: (person: DelegationDto['proxyPerson']) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <PersonSearch
        id="delegation-person"
        label={t('delegations.form.person')}
        hint={t('delegations.form.personHint')}
        path="/delegations/people"
        selected={person}
        onSelect={onChange}
      />
      {person && <Chosen people={[person]} onRemove={() => onChange(null)} />}
    </div>
  );
}
