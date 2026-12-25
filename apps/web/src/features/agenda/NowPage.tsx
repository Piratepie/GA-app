import type { AgendaDto } from '@ga-app/shared';
import { Mic } from 'lucide-react';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CurrentVotes } from '@/features/voting';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useAgenda } from './api';
import { FloorCard } from './FloorCard';
import { ItemContext } from './ItemContext';
import { ItemLinks } from './ItemLinks';
import { LiveStream } from './LiveStream';
import { MotionsCard } from './MotionsCard';

/** The one page to keep open during the plenary. It follows the chair by itself. */
export function NowPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [params] = useSearchParams();
  const { data: agenda, error } = useAgenda(params.get('event') ?? '');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{t('now.title')}</h1>
          {agenda?.event && (
            <p className="text-sm break-words text-muted-foreground">{agenda.event.name}</p>
          )}
        </div>
        {agenda?.event && (
          <Link
            to={`/agenda?event=${agenda.event.id}`}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            {t('now.wholeAgenda')}
          </Link>
        )}
      </div>
      {!agenda && !error && <Skeleton className="h-64 w-full" />}
      {!agenda && error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {agenda && !agenda.event && <Alert variant="info">{t('agenda.noEvent')}</Alert>}
      {agenda?.event && <Plenary agenda={agenda} eventId={agenda.event.id} />}
    </div>
  );
}

/** On a phone everything is in one column, with what somebody has to do now as high as possible. */
function Plenary({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const current = agenda.items.find((item) => item.id === agenda.currentItemId);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-6">
      <div className="min-w-0 space-y-4">
        {agenda.speaking?.isOwn && (
          <Alert variant="success">
            <p className="flex items-center gap-2 font-semibold">
              <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
              {t('now.youSpeak')}
            </p>
          </Alert>
        )}
        <LiveStream url={agenda.streamUrl} />
        <CurrentItem agenda={agenda} />
        {!config.hideVoting && (
          <Suspense fallback={null}>
            <CurrentVotes eventId={eventId} linkedSessionId={current?.votingSession?.id ?? null} />
          </Suspense>
        )}
      </div>
      {current && (
        <div className="min-w-0 space-y-4">
          <MotionsCard agenda={agenda} eventId={eventId} />
          <FloorCard agenda={agenda} eventId={eventId} />
        </div>
      )}
    </div>
  );
}

function CurrentItem({ agenda }: { agenda: AgendaDto }) {
  const { t } = useTranslation();
  if (!agenda.canManage && !agenda.isPublished) {
    return <Alert variant="info">{t('agenda.notPublished')}</Alert>;
  }
  const index = agenda.items.findIndex((item) => item.id === agenda.currentItemId);
  const current = agenda.items[index];
  const next = agenda.items.slice(index + 1).find((item) => !item.isDone);
  return (
    <Card className="space-y-2 p-4 sm:p-5">
      <div aria-live="polite">
        <h2 className="text-xl font-bold break-words">
          {current ? `${index + 1}. ${current.title}` : t('now.noItem')}
        </h2>
      </div>
      {current?.description && (
        <details>
          <summary className="flex min-h-9 cursor-pointer items-center text-sm font-medium">
            {t('now.aboutItem')}
          </summary>
          <p className="break-words whitespace-pre-wrap">{current.description}</p>
        </details>
      )}
      {current && <ItemLinks item={{ ...current, votingSession: null }} />}
      {/* Written on the agenda: here the item can change while somebody is typing */}
      {current && <ItemContext key={current.id} item={current} isReadOnly />}
      {next && (
        <p className="text-sm break-words text-muted-foreground">
          {t('agenda.upNext', { title: next.title })}
        </p>
      )}
    </Card>
  );
}
