import { type AgendaDto, VotingSessionStatus } from '@ga-app/shared';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Skeleton } from '@/components/ui/skeleton';
import { Topic } from '@/features/topics';
import { useCurrentVotes, VotingSession } from '@/features/voting';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AboutItem } from './AboutItem';
import { itemMatter } from './domain/matter';
import { nowVote } from './domain/nowVote';
import { isAgendaShown, whyNoAgenda } from './domain/visibility';
import { DelayBadge } from './ItemTime';
import { LiveStream } from './LiveStream';
import { Programme } from './Programme';
import { useAgenda } from './queries';
import { agendaDelay, currentAndNext } from './times';

/** Where the assembly is in its programme, and below it the page of the vote or the topic of now. */
export function NowPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const { data: agenda, error } = useAgenda(params.get('event') ?? '');

  if (agenda?.event && isAgendaShown(agenda)) {
    return <Now agenda={agenda} event={agenda.event} />;
  }
  return (
    <div className="space-y-5">
      <PageHeader title={t('now.title')} />
      {agenda ? (
        <Alert variant="info">{t(whyNoAgenda(agenda))}</Alert>
      ) : (
        <NotLoaded error={error} className="h-64" />
      )}
    </div>
  );
}

function Now({ agenda, event }: { agenda: AgendaDto; event: { id: string; name: string } }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { current, next, nextTime } = currentAndNext(agenda, config.timezone);
  const delay = agendaDelay(agenda);
  const votes = useCurrentVotes(event.id, current?.votingSession?.id ?? null, !config.hideVoting);
  const matter =
    current &&
    itemMatter(current, { proposals: config.hideProposals, topics: config.hideQATopics });
  const topicId = matter?.topicId;
  const vote = nowVote(votes, current, Boolean(topicId));
  const otherVotes = votes.filter(
    ({ id, status }) => id !== vote?.id && status === VotingSessionStatus.OPEN,
  );
  return (
    <div className="space-y-6">
      <div className="space-y-4 border-b border-border pb-5">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="font-semibold wrap-anywhere">{event.name}</p>
            {delay !== null && <DelayBadge minutes={delay} />}
          </div>
          <div aria-live="polite" className="empty:hidden">
            <p className="sr-only">{current?.title}</p>
            {otherVotes.map(({ id, name }) => (
              <p key={id}>
                {t('now.voteOpen')}{' '}
                <Link to={`/voting/${id}`} className={buttonVariants({ variant: 'link' })}>
                  {name}
                </Link>
              </p>
            ))}
          </div>
        </div>
        <Programme agenda={agenda} />
      </div>
      <LiveStream url={agenda.streamUrl} />
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        {vote ? (
          <VotingSession key={vote.id} id={vote.id} isInNow />
        ) : topicId ? (
          <Topic key={topicId} id={topicId} isInNow />
        ) : (
          <div className="max-w-prose space-y-3">
            <PageHeader title={current?.title ?? t('now.noItem')} />
            {!current && next && (
              <p className="text-lg wrap-anywhere">
                {nextTime
                  ? t('agenda.upNextAt', { title: next.title, time: nextTime })
                  : t('agenda.upNext', { title: next.title })}
              </p>
            )}
            {current && matter && <AboutItem item={current} proposalId={matter.proposalId} />}
          </div>
        )}
      </Suspense>
    </div>
  );
}
