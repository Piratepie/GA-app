import type { StatisticEntityType, StatisticsOverviewDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Card } from '@/components/ui/card';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { ShareBar } from './ShareBar';

/** Where an item opens. The other kinds are only counted as a whole. */
const PATHS: Partial<Record<StatisticEntityType, string>> = {
  TOPICS: '/topics',
  OPPORTUNITIES: '/opportunities',
  COMMUNICATIONS: '/communications',
  PROPOSALS: '/proposals',
};

function ListCard({
  title,
  hint,
  isEmpty = false,
  children,
}: {
  title: string;
  hint?: string;
  isEmpty?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Card className="space-y-3 p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      {isEmpty ? (
        <p className="text-sm text-muted-foreground">{t('statistics.nothing')}</p>
      ) : (
        <ul className="divide-y divide-border text-sm">{children}</ul>
      )}
    </Card>
  );
}

export function ByTypeCard({ byType }: { byType: StatisticsOverviewDto['byType'] }) {
  const { t } = useTranslation();
  const max = Math.max(0, ...byType.map(({ people }) => people));
  return (
    <ListCard title={t('statistics.byType')} isEmpty={byType.length === 0}>
      {byType.map(({ entityType, people }) => (
        <li key={entityType} className="py-2">
          <span className="flex justify-between gap-3">
            <span>{t(`statistics.types.${entityType}`)}</span>
            <span className="tabular-nums">{t('statistics.people', { count: people })}</span>
          </span>
          <ShareBar value={people} max={max} />
        </li>
      ))}
    </ListCard>
  );
}

export function MostReadCard({ items }: { items: StatisticsOverviewDto['mostRead'] }) {
  const { t } = useTranslation();
  return (
    <ListCard title={t('statistics.mostRead')} isEmpty={items.length === 0}>
      {items.map(({ entityType, entityId, name, people }) => (
        <li key={entityId} className="flex items-center justify-between gap-3 py-1">
          <span className="min-w-0">
            <Link
              to={`${PATHS[entityType]}/${entityId}`}
              className="inline-flex min-h-11 items-center font-medium break-words text-esn-cyan-text underline-offset-4 hover:underline"
            >
              {name}
            </Link>
            <span className="block pb-1 text-xs text-muted-foreground">
              {t(`statistics.types.${entityType}`)}
            </span>
          </span>
          <span className="shrink-0 tabular-nums">{t('statistics.people', { count: people })}</span>
        </li>
      ))}
    </ListCard>
  );
}

export function ActivityCard({ activity }: { activity: StatisticsOverviewDto['activity'] }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const isUsed: Record<keyof typeof activity, boolean> = {
    questions: !config.hideQATopics,
    answers: !config.hideQATopics,
    liveMessages: !config.hideQATopics,
    upvotes: !config.hideQATopics,
    floorRequests: !config.hideAgenda,
    proposals: !config.hideProposals,
    applications: !config.hideOpportunities,
  };
  const keys = (Object.keys(isUsed) as Array<keyof typeof activity>).filter((key) => isUsed[key]);
  return (
    <ListCard title={t('statistics.activity')} isEmpty={keys.length === 0}>
      {keys.map((key) => (
        <li key={key} className="flex justify-between gap-3 py-2">
          <span>{t(`statistics.activities.${key}`)}</span>
          <span className="tabular-nums">{activity[key].toLocaleString()}</span>
        </li>
      ))}
    </ListCard>
  );
}

export function TurnoutCard({ votes }: { votes: NonNullable<StatisticsOverviewDto['turnout']> }) {
  const { t } = useTranslation();
  return (
    <ListCard
      title={t('statistics.turnout')}
      hint={t('statistics.turnoutHint')}
      isEmpty={votes.length === 0}
    >
      {votes.map(({ id, name, seats, voted }) => (
        <li key={id} className="py-2">
          <Link
            to={`/voting/${id}`}
            className="inline-flex min-h-11 items-center font-medium break-words text-esn-cyan-text underline-offset-4 hover:underline"
          >
            {name}
          </Link>
          <span className="block tabular-nums">
            {t('statistics.turnoutOf', {
              voted: voted.toLocaleString(),
              seats: seats.toLocaleString(),
              percent: (voted / seats).toLocaleString(undefined, { style: 'percent' }),
            })}
          </span>
          <ShareBar value={voted} max={seats} />
        </li>
      ))}
    </ListCard>
  );
}
