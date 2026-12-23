import type { UserBadgeDto } from '@ga-app/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeImage } from '@/components/badges/BadgeImage';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { apiGet } from '@/lib/api';
import { formatDate } from '@/lib/dates';
import { useErrorMessage } from '@/lib/useErrorMessage';

const MY_BADGES = ['badges', 'mine'] as const;

export function BadgesSection() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { data, error } = useQuery({
    queryKey: MY_BADGES,
    queryFn: () => apiGet<{ badges: UserBadgeDto[] }>('/users/me/badges'),
    staleTime: 0,
  });
  const [opened, setOpened] = useState<UserBadgeDto | null>(null);

  return (
    <section aria-labelledby="badges" className="space-y-3">
      <h2 id="badges" className="text-xl font-bold">
        {t('badges.title')}
      </h2>
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data?.badges.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('badges.empty')}</p>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {data?.badges.map((badge) => (
          <li key={badge.badgeId}>
            <button
              type="button"
              onClick={() => setOpened(badge)}
              className="h-full w-full cursor-pointer rounded-xl"
            >
              <Card className="flex h-full flex-col items-center gap-2 p-4 text-center transition-colors hover:border-primary">
                <BadgeImage url={badge.imageUrl} />
                <span className="w-full text-sm font-semibold break-words">{badge.name}</span>
                {!badge.firstSeenAt && <Badge variant="default">{t('badges.unseen')}</Badge>}
              </Card>
            </button>
          </li>
        ))}
      </ul>
      {opened && <BadgeDialog badge={opened} onClose={() => setOpened(null)} />}
    </section>
  );
}

function BadgeDialog({ badge, onClose }: { badge: UserBadgeDto; onClose: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { badgeId } = badge;

  // Asking for a badge is what marks it as seen, so the celebration shows once
  useEffect(() => {
    apiGet<UserBadgeDto>(`/users/me/badges/${encodeURIComponent(badgeId)}`)
      .then(() => queryClient.invalidateQueries({ queryKey: MY_BADGES }))
      .catch(() => {
        // It stays marked as new, which is harmless
      });
  }, [badgeId, queryClient]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <div className="flex flex-col items-center gap-3 text-center">
          <BadgeImage
            url={badge.imageUrl}
            className={badge.firstSeenAt ? 'h-36 w-36' : 'h-36 w-36 badge-celebration'}
          />
          {!badge.firstSeenAt && (
            <p className="font-semibold text-esn-pink-text">{t('badges.congratulations')}</p>
          )}
          <DialogTitle className="pr-0">{badge.name}</DialogTitle>
          <DialogDescription>{badge.description}</DialogDescription>
          <p className="text-xs text-muted-foreground">
            {t('badges.earnedOn', { date: formatDate(badge.earnedAt) })}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
