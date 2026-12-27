import type { PaginationMeta } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Button } from './button';

export function Pagination({
  meta,
  onPageChange,
}: {
  meta: PaginationMeta;
  onPageChange: (page: number) => void;
}) {
  const { t } = useTranslation();
  if (meta.totalPages <= 1) return null;
  return (
    <nav
      aria-label={t('common.pages')}
      className="flex flex-wrap items-center justify-center gap-3"
    >
      <Button
        variant="outline"
        disabled={meta.page <= 1}
        onClick={() => onPageChange(meta.page - 1)}
      >
        {t('common.previous')}
      </Button>
      <span className="text-sm text-muted-foreground">
        {t('common.pageOf', { page: meta.page, total: meta.totalPages })}
      </span>
      <Button
        variant="outline"
        disabled={meta.page >= meta.totalPages}
        onClick={() => onPageChange(meta.page + 1)}
      >
        {t('common.next')}
      </Button>
    </nav>
  );
}
