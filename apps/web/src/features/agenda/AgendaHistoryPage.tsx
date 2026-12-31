import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/components/ui/empty-state';
import { NotLoaded } from '@/components/ui/not-loaded';
import { AgendaHistory } from './AgendaHistory';
import { isAgendaShown, whyNoAgenda } from './domain/visibility';
import { useAgenda } from './queries';

export function AgendaHistoryPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const { data: agenda, error } = useAgenda(params.get('event') ?? '');
  return (
    <Page>
      {agenda?.event && isAgendaShown(agenda) ? (
        <AgendaHistory key={agenda.event.id} agenda={agenda} eventId={agenda.event.id} />
      ) : (
        <>
          <PageHeader
            title={t('agenda.history.title')}
            back={{ to: '/agenda', label: t('agenda.title') }}
          />
          {agenda ? <EmptyState>{t(whyNoAgenda(agenda))}</EmptyState> : <NotLoaded error={error} />}
        </>
      )}
    </Page>
  );
}
