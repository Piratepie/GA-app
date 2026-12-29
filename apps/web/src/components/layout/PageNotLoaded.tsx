import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/apiError';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { PageProblem } from './PageProblem';

/**
 * `NotLoaded` for a whole page: `if (!data) return <PageNotLoaded error={error} />`. Something that
 * is gone, or that somebody may not see, stays that way, so only other failures can be tried again.
 */
export function PageNotLoaded({ error }: { error: unknown }) {
  return error ? <FailedPage error={error} /> : <Skeleton className="h-96 w-full" />;
}

function FailedPage({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const isFinal = error instanceof ApiError && [403, 404].includes(error.status);
  return (
    <PageProblem
      title={t(isFinal ? 'common.notFoundTitle' : 'common.notLoadedTitle')}
      text={errorMessage(error)}
    >
      {!isFinal && (
        <Button onClick={() => void queryClient.refetchQueries({ type: 'active' })}>
          {t('common.retry')}
        </Button>
      )}
    </PageProblem>
  );
}
