import type { BadgeDto, UserBadgeDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { BadgeImage } from '@/components/badges/BadgeImage';
import { badgeRule } from '@/components/badges/badgeRule';
import { Section } from '@/components/layout/Section';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorAlert } from '@/components/ui/error-alert';
import { useAuth } from '@/lib/AuthContext';
import { formatDate } from '@/lib/dates';
import { useAllBadges, useMarkBadgeSeen, useMyBadges } from './queries';

/** Only the badges somebody has. Which others there are stays a surprise. */
export function BadgesSection() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { data, error } = useMyBadges();
  const all = useAllBadges();
  const openError = error ?? all.error;
  const [opened, setOpened] = useState<UserBadgeDto | null>(null);

  return (
    <>
      <Section
        title={t('badges.title')}
        actions={
          can('badges.manage') && (
            <Link
              to="/configurations?tab=badges"
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('configurations.badges.manage')}
            </Link>
          )
        }
      >
        <ErrorAlert error={openError} />
        {data?.badges.length === 0 && <EmptyState>{t('badges.empty')}</EmptyState>}
        <ul className="grid grid-cols-2 gap-x-3 gap-y-4 empty:hidden sm:grid-cols-3 xl:grid-cols-4">
          {data?.badges.map((badge) => (
            <li key={badge.badgeId} className="min-w-0">
              <button
                type="button"
                onClick={() => setOpened(badge)}
                className="group flex h-full w-full cursor-pointer flex-col items-center gap-2 rounded-control px-2 py-3 text-center hover:bg-workspace"
              >
                <BadgeImage url={badge.imageUrl} className="size-24 sm:size-28" />
                <span className="max-w-full font-semibold wrap-anywhere group-hover:underline">
                  {badge.name}
                </span>
                {badge.firstSeenAt ? (
                  <span className="text-sm text-muted-foreground">
                    {formatDate(badge.earnedAt)}
                  </span>
                ) : (
                  <Badge variant="default">{t('badges.unseen')}</Badge>
                )}
              </button>
            </li>
          ))}
        </ul>
      </Section>
      {opened && (
        <BadgeDialog
          badge={opened}
          definition={all.data?.badges.find((badge) => badge.id === opened.badgeId)}
          onClose={() => setOpened(null)}
        />
      )}
    </>
  );
}

function BadgeDialog({
  badge,
  definition,
  onClose,
}: {
  badge: UserBadgeDto;
  definition: BadgeDto | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const rule = definition && badgeRule(t, definition);
  useMarkBadgeSeen(badge.badgeId);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <div className="flex flex-col items-center gap-4 pt-4 pb-2 text-center">
          <BadgeImage
            url={badge.imageUrl}
            className={badge.firstSeenAt ? 'size-44' : 'size-44 badge-celebration'}
          />
          <div className="space-y-1">
            {!badge.firstSeenAt && (
              <p className="font-semibold text-esn-pink-text">{t('badges.congratulations')}</p>
            )}
            <DialogTitle className="pe-0 text-2xl wrap-anywhere">{badge.name}</DialogTitle>
            <p className="text-sm text-muted-foreground">
              {t('badges.earnedOn', { date: formatDate(badge.earnedAt) })}
            </p>
          </div>
          <DialogDescription className="text-base text-foreground">
            {badge.description}
          </DialogDescription>
          {rule && <p className="text-sm text-muted-foreground">{t('badges.howTo', { rule })}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
