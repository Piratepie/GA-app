import { type DelegationDto, type DelegationListDto, DelegationStatus } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { EventSwitcher } from '@/components/layout/EventSwitcher';
import { EditorLink } from '@/components/layout/editor-route';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Note } from '@/components/ui/note';
import { Cell, Rows, RowTitle } from '@/components/ui/rows';
import { formatDate } from '@/lib/dates';
import { DelegationCells } from './DelegationCells';
import { formPath, stateOf } from './domain/delegation';
import { useDelegations } from './queries';

/** Who represents each National Organisation at an assembly, and who casts its vote. */
export function DelegatesPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const { data, error } = useDelegations(params.get('event') ?? '');
  const event = data?.event;

  return (
    <Page>
      <PageHeader
        title={t('delegations.title')}
        back={{ to: '/voting', label: t('voting.back') }}
        intro={<EventSwitcher event={event} />}
      />
      {!data && <NotLoaded error={error} className="h-64" />}
      {data && !event && <Note>{t('agenda.noEvent')}</Note>}
      {data && event && <Overview data={data} eventId={event.id} />}
    </Page>
  );
}

type Entry = { id: string; name: string; delegation?: DelegationDto };

/** What needs work first; who is confirmed needs nothing any more. */
const WORK_ORDER = ['SUBMITTED', 'toSign', 'RETURNED', 'missing', 'CONFIRMED'] as const;
const stateOfEntry = ({ delegation }: Entry) => (delegation ? stateOf(delegation) : 'missing');

function Overview({ data, eventId }: { data: DelegationListDto; eventId: string }) {
  const { t } = useTranslation();
  const { delegations, organisations, ownOrganisation, canManage } = data;
  const entriesOf = (list: readonly { id: string; name: string }[]): Entry[] =>
    list.map(({ id, name }) => {
      const delegation = delegations.find((entry) => entry.organisation.id === id);
      return { id, name, ...(delegation && { delegation }) };
    });
  const own = ownOrganisation ? entriesOf([ownOrganisation]) : [];
  const shown = new Set([
    ownOrganisation?.id,
    ...data.regions.flatMap((region) => region.organisations.map(({ id }) => id)),
  ]);
  const others = entriesOf(
    delegations.map(({ organisation }) => organisation).filter(({ id }) => !shown.has(id)),
  );
  const isRegistered = own[0]?.delegation !== undefined;
  const table = (entries: Entry[]) => (
    <DelegationRows entries={entries} eventId={eventId} canManage={canManage} />
  );

  if (canManage) {
    // Also who registered before losing the right to vote
    const known = new Set(organisations.map(({ id }) => id));
    const entries = entriesOf([
      ...organisations,
      ...delegations.map(({ organisation }) => organisation).filter(({ id }) => !known.has(id)),
    ]);
    const counts = WORK_ORDER.map((state) => ({
      state,
      count: entries.filter((entry) => stateOfEntry(entry) === state).length,
    })).filter(({ count }) => count > 0);
    return (
      <div className="space-y-4">
        <Deadline data={data} />
        {organisations.length === 0 && <Note>{t('delegations.noOrganisations')}</Note>}
        {entries.length > 0 && (
          <>
            <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {counts.map(({ state, count }) => (
                <li key={state}>
                  <b className="me-1.5 text-xl tabular-nums">{count}</b>
                  {t(`delegations.groups.${state}`)}
                </li>
              ))}
            </ul>
            {table(
              WORK_ORDER.flatMap((state) =>
                entries.filter((entry) => stateOfEntry(entry) === state),
              ),
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Deadline data={data} />
      {ownOrganisation && !isRegistered && (
        <section className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="min-w-0 text-lg font-semibold break-words">
            {t('delegations.notRegistered', { name: ownOrganisation.name })}
          </h2>
          {data.isOpen && (
            <EditorLink to={formPath(eventId, ownOrganisation.id)} className={buttonVariants()}>
              {t('delegations.register')}
            </EditorLink>
          )}
        </section>
      )}
      {isRegistered && <Section title={t('delegations.groups.own')}>{table(own)}</Section>}
      {data.regions.map((region) => {
        const entries = entriesOf(region.organisations);
        return (
          <Section key={region.id} title={region.name}>
            <p className="text-sm text-muted-foreground">
              {t('delegations.region.confirmed', {
                confirmed: entries.filter(
                  (entry) => stateOfEntry(entry) === DelegationStatus.CONFIRMED,
                ).length,
                count: entries.length,
              })}
            </p>
            {table(entries)}
          </Section>
        );
      })}
      {others.length > 0 && (
        <Section title={t('delegations.groups.others')}>{table(others)}</Section>
      )}
      {!ownOrganisation && others.length === 0 && data.regions.length === 0 && (
        <Note>{t('delegations.nothing')}</Note>
      )}
    </div>
  );
}

function DelegationRows({
  entries,
  eventId,
  canManage,
}: {
  entries: readonly Entry[];
  eventId: string;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Rows
      items={entries}
      names={[t('columns.organisation'), t('columns.voter'), t('columns.status')]}
      columns="lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_16rem]"
    >
      {({ id, name, delegation }) =>
        delegation ? (
          <DelegationCells delegation={delegation} eventId={eventId} canManage={canManage} />
        ) : (
          <>
            <RowTitle headingLevel={3}>{name}</RowTitle>
            <Cell>{t('delegations.nobody')}</Cell>
            <div className="flex flex-1 items-center justify-between gap-2">
              <Badge>{t('delegations.groups.missing')}</Badge>
              {canManage && (
                <EditorLink
                  to={formPath(eventId, id)}
                  aria-label={`${t('delegations.enter')}: ${name}`}
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  {t('delegations.enter')}
                </EditorLink>
              )}
            </div>
          </>
        )
      }
    </Rows>
  );
}

function Deadline({ data }: { data: DelegationListDto }) {
  const { t } = useTranslation();
  if (!data.submitBy) {
    return <Note>{t(data.canManage ? 'delegations.noStartManage' : 'delegations.noStart')}</Note>;
  }
  // A calendar day has no time zone, so it must not shift by one.
  const date = formatDate(data.submitBy, 'UTC');
  return (
    <p className="text-sm text-muted-foreground">
      {t(data.isOpen ? 'delegations.until' : 'delegations.closed', { date })}
    </p>
  );
}
