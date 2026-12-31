import { type DelegationDto, type DelegationListDto, DelegationStatus } from '@ga-app/shared';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { ListSearch } from '@/components/ListSearch';
import { EventSwitcher } from '@/components/layout/EventSwitcher';
import { EditorLink } from '@/components/layout/editor-route';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { VoterPages } from '@/components/layout/VoterPages';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Note } from '@/components/ui/note';
import { Cell, ListControls, Nothing, RowActions, Rows, RowTitle } from '@/components/ui/rows';
import { useAuth } from '@/lib/AuthContext';
import { DelegationCells } from './DelegationCells';
import { formPath, heldBy, holderOf, letterPath, stateOf } from './domain/delegation';
import { LetterLink } from './LetterField';
import { OwnDelegation } from './OwnDelegation';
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
        intro={event && isClosedFor(data) && t('delegations.closed')}
        actions={event && data.canManage && <LetterLink path={letterPath(event.id)} />}
      />
      <VoterPages eventId={event?.id} />
      {!data && <NotLoaded error={error} className="h-64" />}
      {data && !event && <Note>{t('agenda.noEvent')}</Note>}
      {data && event && <Overview data={data} eventId={event.id} />}
    </Page>
  );
}

type Entry = { id: string; name: string; delegation?: DelegationDto };

/** What needs work first; who is confirmed needs nothing any more. */
const WORK_ORDER = ['SUBMITTED', 'toSign', 'RETURNED', 'missing', 'CONFIRMED'] as const;
const isProxy = ({ delegation }: Entry) =>
  delegation !== undefined && holderOf(delegation) !== undefined;
const stateOfEntry = ({ delegation }: Entry) => (delegation ? stateOf(delegation) : 'missing');

function Overview({ data, eventId }: { data: DelegationListDto; eventId: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { delegations, organisations, ownOrganisation, canManage } = data;
  const entriesOf = (list: readonly { id: string; name: string }[]): Entry[] =>
    list.map(({ id, name }) => {
      const delegation = delegations.find((entry) => entry.organisation.id === id);
      return { id, name, ...(delegation && { delegation }) };
    });
  const ownDelegation = delegations.find(
    ({ organisation }) => organisation.id === ownOrganisation?.id,
  );
  const inRegions = new Set(
    data.regions.flatMap((region) => region.organisations.map(({ id }) => id)),
  );
  const rest = delegations.filter(
    ({ organisation }) =>
      organisation.id !== ownOrganisation?.id && !inRegions.has(organisation.id),
  );
  const isHeld = ({ proxyOrganisation, proxyPerson }: DelegationDto) =>
    (ownOrganisation !== null && proxyOrganisation?.id === ownOrganisation.id) ||
    (proxyPerson !== null && proxyPerson.id === user?.id);
  const held = entriesOf(rest.filter(isHeld).map(({ organisation }) => organisation));
  const others = entriesOf(
    rest.filter((entry) => !isHeld(entry)).map(({ organisation }) => organisation),
  );
  const table = (entries: Entry[]) => (
    <DelegationRows entries={entries} data={data} eventId={eventId} />
  );

  if (canManage) {
    // Also who registered before losing the right to vote
    const known = new Set(organisations.map(({ id }) => id));
    const entries = entriesOf([
      ...organisations,
      ...delegations.map(({ organisation }) => organisation).filter(({ id }) => !known.has(id)),
    ]);
    return (
      <div>
        {entries.length === 0 && (
          <>
            <ListControls>
              <EventSwitcher event={data.event} />
            </ListControls>
            <Note>{t('delegations.noOrganisations')}</Note>
          </>
        )}
        {entries.length > 0 && (
          <TeamList
            entries={entries}
            data={data}
            eventId={eventId}
            leading={<EventSwitcher event={data.event} />}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <ListControls>
        <EventSwitcher event={data.event} />
      </ListControls>
      {ownOrganisation && (
        <OwnDelegation
          data={data}
          eventId={eventId}
          organisation={ownOrganisation}
          delegation={ownDelegation}
        />
      )}
      {held.length > 0 && <Section title={t('delegations.groups.held')}>{table(held)}</Section>}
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
        <Section
          title={t(
            ownOrganisation || held.length > 0 || inRegions.size > 0
              ? 'delegations.groups.others'
              : 'delegations.groups.part',
          )}
        >
          {table(others)}
        </Section>
      )}
      {!ownOrganisation && rest.length === 0 && data.regions.length === 0 && (
        <Note>{t('delegations.nothing')}</Note>
      )}
    </div>
  );
}

type Shown = 'all' | 'proxy' | (typeof WORK_ORDER)[number];

/** All organisations, with how many wait for what. A choice shows only those. */
function TeamList({
  entries,
  data,
  eventId,
  leading,
}: {
  entries: readonly Entry[];
  data: DelegationListDto;
  eventId: string;
  leading: ReactNode;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Shown>('all');
  const inOrder = WORK_ORDER.flatMap((each) =>
    entries.filter((entry) => stateOfEntry(entry) === each),
  );
  const inState = (state: Shown) => {
    if (state === 'all') return inOrder;
    if (state === 'proxy') return inOrder.filter(isProxy);
    return entries.filter((entry) => stateOfEntry(entry) === state);
  };
  const filters = (['all', ...WORK_ORDER, 'proxy'] as const)
    .map((id) => ({ id, label: t(`delegations.groups.${id}`), count: inState(id).length }))
    // Nothing to look at behind a zero, except for the one that is open.
    .filter(({ id, count }) => id === 'all' || id === filter || count > 0);
  const shown = inState(filter).filter((entry) => matchesSearch(entry, search));
  return (
    <div>
      <ListSearch
        leading={leading}
        label={t('delegations.search')}
        filterLabel={t('delegations.filter')}
        search={search}
        onSearch={setSearch}
        filter={filter}
        filters={filters}
        onFilter={setFilter}
      />
      {shown.length === 0 ? (
        <p role="status" className="py-6 text-sm text-muted-foreground">
          {t('common.noResults')}
        </p>
      ) : (
        <DelegationRows entries={shown} data={data} eventId={eventId} />
      )}
    </div>
  );
}

/** Searches in the organisation and in the people who vote for it or represent it. */
const matchesSearch = ({ name, delegation }: Entry, search: string): boolean =>
  [
    name,
    delegation?.organisation.code,
    delegation?.voter?.name,
    delegation?.proxyOrganisation?.name,
    ...(delegation?.delegates.map((person) => person.name) ?? []),
  ]
    .join(' ')
    .toLowerCase()
    .includes(search.trim().toLowerCase());

function DelegationRows({
  entries,
  data: { canManage, delegations },
  eventId,
}: {
  entries: readonly Entry[];
  data: DelegationListDto;
  eventId: string;
}) {
  const { t } = useTranslation();
  return (
    <Rows
      items={entries}
      names={[
        t('columns.organisation'),
        t('columns.voter'),
        t('delegations.proof'),
        t('columns.status'),
        '',
      ]}
      columns="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_8.5rem_9.5rem_10.5rem]"
    >
      {({ id, name, delegation }) =>
        delegation ? (
          <DelegationCells
            delegation={delegation}
            eventId={eventId}
            canManage={canManage}
            holds={heldBy(delegations, id)}
          />
        ) : (
          <>
            <RowTitle headingLevel={3}>{name}</RowTitle>
            <Cell>
              <Nothing />
            </Cell>
            <Cell>
              <Nothing />
            </Cell>
            <div>
              <Badge>{t('delegations.groups.missing')}</Badge>
            </div>
            <RowActions>
              {canManage && (
                <EditorLink
                  to={formPath(eventId, id)}
                  aria-label={`${t('delegations.enter')}: ${name}`}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  {t('delegations.enter')}
                </EditorLink>
              )}
            </RowActions>
          </>
        )
      }
    </Rows>
  );
}

/** Who can register has to know when that is over. */
const isClosedFor = (data: DelegationListDto) =>
  !data.isOpen && (data.canManage || data.ownOrganisation !== null || data.regions.length > 0);
