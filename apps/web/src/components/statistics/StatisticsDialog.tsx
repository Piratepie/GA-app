import type { StatisticEntityType } from '@ga-app/shared';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { LazyEngagementStatistics } from './LazyEngagementStatistics';

export function StatisticsDialog({
  entityType,
  entityId,
  onClose,
}: {
  entityType: StatisticEntityType;
  entityId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogTitle className="mb-4">{t('statistics.title')}</DialogTitle>
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <LazyEngagementStatistics item={{ entityType, entityId }} />
        </Suspense>
      </DialogContent>
    </Dialog>
  );
}
