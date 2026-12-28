import type { DelegationListDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DisclosureList } from '@/components/ui/disclosure';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/dates';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { formPath, stateOf, useDelegations } from './api';
import { DelegationRow } from './DelegationRow';

/** Who represents each National Organisation at an assembly, and who casts its vote. */
export function DelegatesPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const events = useEventOptions();
  const [params, setParams] = useSearchParams();
  const { data, error, isLoading } = useDelegations(params.get('event') ?? '');
  const event = data?.event;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('delegations.title')}
        back={{ to: '/voting', label: t('voting.back') }}
        intro={t('delegations.intro')}
      />
      {event && events.length > 1 && (
        <div className="max-w-sm">
          <Field id="delegations-event" label={t('agenda.event')}>
            <Select
              id="delegations-event"
              value={event.id}
              onChange={(change) => setParams({ event: change.target.value }, { replace: true })}
            >
              {events.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
      {isLoading && <Skeleton className="h-64 w-full" />}
      {!data && error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data && !event && <Alert variant="info">{t('agenda.noEvent')}</Alert>}
      {data && event && <Overview data={data} eventId={event.id} />}
    </div>
  );
}

function Overview({ data, eventId }: { data: DelegationListDto; eventId: string }) {
  const { t } = useTranslation();
  const { delegations, organisations, ownOrganisation, canManage } = data;
  const registered = new Set(delegations.map((entry) => entry.organisation.id));
  const own = delegations.filter((entry) => entry.organisation.id === ownOrganisation?.id);
  const inRegions = new Set(
    data.regions.flatMap(({ organisations }) => organisations.map(({ id }) => id)),
  );
  const others = delegations.filter(
    (entry) => !own.includes(entry) && !inRegions.has(entry.organisation.id),
  );
  const missing = organisations.filter((entry) => !registered.has(entry.id));
  const rows = (entries: typeof delegations) => (
    <DisclosureList>
      {entries.map((entry) => (
        <DelegationRow
          key={entry.id}
          delegation={entry}
          eventId={eventId}
          canManage={canManage}
          isOpenAtFirst={!canManage}
        />
      ))}
    </DisclosureList>
  );

  return (
    <>
      <Deadline data={data} />
      {canManage ? (
        <>
          {organisations.length === 0 && (
            <Alert variant="info">{t('delegations.noOrganisations')}</Alert>
          )}
          {(['SUBMITTED', 'toSign', 'RETURNED', 'CONFIRMED'] as const).map((status) => {
            const entries = delegations.filter((entry) => stateOf(entry) === status);
            return (
              entries.length > 0 && (
                <Section key={status} title={t(`delegations.groups.${status}`)} entries={entries}>
                  {rows(entries)}
                </Section>
              )
            );
          })}
          {missing.length > 0 && (
            <Section title={t('delegations.groups.missing')} entries={missing}>
              <Card className="px-5 py-2">
                <ul className="divide-y divide-border">
                  {missing.map(({ id, name }) => (
                    <li key={id} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0 break-words">{name}</span>
                      <Link
                        to={formPath(eventId, id)}
                        aria-label={`${t('delegations.enter')}: ${name}`}
                        className={buttonVariants({ variant: 'outline' })}
                      >
                        {t('delegations.enter')}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </Section>
          )}
        </>
      ) : (
        <>
          {ownOrganisation && own.length === 0 && (
            <Card className="space-y-3 p-5">
              <p className="font-semibold">
                {t('delegations.notRegistered', { name: ownOrganisation.name })}
              </p>
              {data.isOpen && (
                <Link to={formPath(eventId, ownOrganisation.id)} className={buttonVariants()}>
                  {t('delegations.register')}
                </Link>
              )}
            </Card>
          )}
          {own.length > 0 && <h2 className="sr-only">{t('delegations.groups.own')}</h2>}
          {rows(own)}
          {data.regions.map((region) => (
            <Region key={region.id} region={region} delegations={delegations} eventId={eventId} />
          ))}
          {others.length > 0 && (
            <Section title={t('delegations.groups.others')} entries={others}>
              {rows(others)}
            </Section>
          )}
          {!ownOrganisation && others.length === 0 && data.regions.length === 0 && (
            <Alert variant="info">{t('delegations.nothing')}</Alert>
          )}
        </>
      )}
    </>
  );
}

/** For whoever supports these organisations: which ones still have to do something? */
function Region({
  region,
  delegations,
  eventId,
}: {
  region: DelegationListDto['regions'][number];
  delegations: DelegationListDto['delegations'];
  eventId: string;
}) {
  const { t } = useTranslation();
  const entries = region.organisations.map((organisation) => ({
    organisation,
    delegation: delegations.find((entry) => entry.organisation.id === organisation.id),
  }));
  const confirmed = entries.filter(({ delegation }) => delegation?.status === 'CONFIRMED').length;
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold break-words">{region.name}</h2>
        <p className="text-sm text-muted-foreground">
          {t('delegations.region.confirmed', { confirmed, count: entries.length })}
        </p>
      </div>
      <DisclosureList>
        {entries.map(({ organisation, delegation }) =>
          delegation ? (
            <DelegationRow
              key={organisation.id}
              delegation={delegation}
              eventId={eventId}
              canManage={false}
            />
          ) : (
            <p key={organisation.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1 font-semibold break-words">{organisation.name}</span>
              <Badge variant="outline">{t('delegations.groups.missing')}</Badge>
            </p>
          ),
        )}
      </DisclosureList>
    </section>
  );
}

function Section({
  title,
  entries,
  children,
}: {
  title: string;
  entries: readonly unknown[];
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">
        {title} ({entries.length})
      </h2>
      {children}
    </section>
  );
}

function Deadline({ data }: { data: DelegationListDto }) {
  const { t } = useTranslation();
  if (!data.submitBy) {
    return (
      <Alert variant="info">
        {t(data.canManage ? 'delegations.noStartManage' : 'delegations.noStart')}
      </Alert>
    );
  }
  // A calendar day has no time zone, so it must not shift by one.
  const date = formatDate(data.submitBy, 'UTC');
  return (
    <p className="text-sm">
      {t(data.isOpen ? 'delegations.until' : 'delegations.closed', { date })}
    </p>
  );
}
