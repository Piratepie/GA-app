import {
  AUTOMATIC_BADGE_IDS,
  AUTOMATIC_BADGES,
  type BadgeDto,
  type BadgeProgressDto,
  isAutomaticBadgeId,
} from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeImage } from '@/components/badges/BadgeImage';
import { badgeRule } from '@/components/badges/badgeRule';
import { Card } from '@/components/ui/card';
import { apiGet } from '@/lib/api';
import { isModuleHidden } from '@/lib/modules';
import { usePublicConfig } from '@/lib/PublicConfigContext';

const GRID = 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3';

/** Every badge somebody does not have yet, with what to do for it. */
export function BadgesToEarn({
  badges,
  earnedIds,
}: {
  badges: readonly BadgeDto[];
  earnedIds: ReadonlySet<string>;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { data } = useQuery({
    queryKey: ['badges', 'progress'],
    queryFn: () => apiGet<BadgeProgressDto>('/users/me/badge-progress'),
    staleTime: 0,
  });
  const counts = new Map(data?.progress.map(({ badgeId, count }) => [badgeId, count]));

  const missing = badges.filter((badge) => !earnedIds.has(badge.id));
  const byHand = missing.filter((badge) => !badge.automatic?.isOn);
  // In the order of the list in the code, which starts with the easy ones.
  const automatic = AUTOMATIC_BADGE_IDS.flatMap(
    (id) => missing.find((badge) => badge.id === id && badge.automatic?.isOn) ?? [],
  ).filter(
    ({ id }) => isAutomaticBadgeId(id) && !isModuleHidden(config, AUTOMATIC_BADGES[id].module),
  );

  return (
    <>
      {automatic.length > 0 && (
        <div className="space-y-3 pt-2">
          <h3 className="font-semibold">{t('badges.toEarn')}</h3>
          <ul className={GRID}>
            {automatic.map((badge) => (
              <BadgeCard key={badge.id} badge={badge} text={badgeRule(t, badge) ?? ''}>
                {counts.has(badge.id) && badge.automatic && (
                  <Progress count={counts.get(badge.id) ?? 0} goal={badge.automatic.goal} />
                )}
              </BadgeCard>
            ))}
          </ul>
        </div>
      )}
      {byHand.length > 0 && (
        <details className="pt-2">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline-offset-4 hover:underline">
            {t('badges.byHand', { count: byHand.length })}
          </summary>
          <p className="mb-3 text-sm text-muted-foreground">{t('badges.byHandHint')}</p>
          <ul className={GRID}>
            {byHand.map((badge) => (
              <BadgeCard key={badge.id} badge={badge} text={badge.description} />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function BadgeCard({
  badge,
  text,
  children,
}: {
  badge: BadgeDto;
  text: string;
  children?: ReactNode;
}) {
  return (
    <li>
      <Card className="flex h-full items-center gap-3 p-3">
        <BadgeImage url={badge.imageUrl} className="h-14 w-14 shrink-0 opacity-60 grayscale" />
        <div className="min-w-0 flex-1 space-y-1 text-sm break-words">
          <p className="font-semibold">{badge.name}</p>
          <p className="text-muted-foreground">{text}</p>
          {children}
        </div>
      </Card>
    </li>
  );
}

function Progress({ count, goal }: { count: number; goal: number }) {
  const { t } = useTranslation();
  // More than the goal is possible after it was lowered; the next time gives the badge.
  const done = Math.min(count, goal);
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
        <div className="h-full bg-primary" style={{ width: `${(done / goal) * 100}%` }} />
      </div>
      <span className="text-xs text-muted-foreground">{t('badges.progress', { done, goal })}</span>
    </div>
  );
}
