import type { SeatListDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { EventSwitcher } from '@/components/layout/EventSwitcher';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { VoterPages } from '@/components/layout/VoterPages';
import { ActionBar } from '@/components/ui/action-bar';
import { EmptyState } from '@/components/ui/empty-state';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Note } from '@/components/ui/note';
import { ListControls } from '@/components/ui/rows';
import { apiUrl } from '@/lib/basePath';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { useSeatList } from '../queries';
import { useVotingAccess } from '../useVotingAccess';
import { AddSeats } from './AddSeats';
import { RegisteredVoters } from './RegisteredVoters';
import { SeatTable } from './SeatTable';

/** Who may vote at an assembly: one list for all its votes and roll calls. */
export function VotersPage() {
  const { t } = useTranslation();
  const { canManage } = useVotingAccess();
  const [params] = useSearchParams();
  const { event, isLoading } = useCurrentEvent();
  const eventId = params.get('event') ?? event?.id ?? null;
  const { data: list, error } = useSeatList(eventId);

  return (
    <Page>
      <PageHeader
        title={t('voting.voters.title')}
        back={{ to: '/voting', label: t('voting.back') }}
        actions={
          <ActionBar
            label={t('voting.voters.title')}
            align="end"
            more={[
              list !== undefined &&
                list.seats.length > 0 && {
                  label: t('voting.voters.export'),
                  downloadHref: apiUrl(`/seat-lists/${list.id}/export`),
                },
            ]}
          >
            {list && canManage && <AddSeats list={list} />}
          </ActionBar>
        }
      />
      <VoterPages eventId={eventId} />
      {!eventId && !isLoading && <Note>{t('agenda.noEvent')}</Note>}
      {eventId && !list && <NotLoaded error={error} />}
      {list && <Voters list={list} />}
    </Page>
  );
}

function Voters({ list }: { list: SeatListDto }) {
  const { t } = useTranslation();
  const { canManage } = useVotingAccess();
  const { seats } = list;
  const event = <EventSwitcher event={list} />;
  if (seats.length === 0) {
    return (
      <div>
        <ListControls>{event}</ListControls>
        <EmptyState>{t('voting.voters.emptyList')}</EmptyState>
      </div>
    );
  }
  return (
    <>
      <div className="space-y-2 empty:hidden">
        <RegisteredVoters list={list} />
      </div>
      <SeatTable key={list.id} list={list} canRemove={canManage} leading={event} />
    </>
  );
}
