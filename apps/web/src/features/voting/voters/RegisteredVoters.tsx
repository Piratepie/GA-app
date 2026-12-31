import type { SeatListDto } from '@ga-app/shared';
import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { useToast } from '@/components/ui/toast';
import { useAssignRegisteredVoters, useRegisteredVoters } from '../queries';
import { useVotingAccess } from '../useVotingAccess';

/** Compares the voter list with the Voting Delegates and proxies that the GA CT confirmed. */
export function RegisteredVoters({ list }: { list: SeatListDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const { canManage } = useVotingAccess();
  const { data } = useRegisteredVoters(list.id);
  const assign = useAssignRegisteredVoters(list.id);
  if (!data || data.changes.length + data.missing.length === 0) return null;
  const { changes, missing } = data;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <TriangleAlert className="size-4 shrink-0 text-warning-text" aria-hidden="true" />
        {changes.length > 0
          ? t('voting.registered.changes', { count: changes.length })
          : t('voting.registered.missingCount', { count: missing.length })}
      </p>
      <DetailDialog title={t('voting.registered.title')}>
        {changes.length > 0 && (
          <ul className="text-sm">
            {changes.map((change) => (
              <li key={change.ticketId} className="py-2 wrap-anywhere">
                <span className="font-medium">{change.label}:</span>{' '}
                {t('voting.registered.change', {
                  from: change.currentHolder ?? t('voting.voters.nobody'),
                  to: change.newHolder,
                })}
                {change.proxyHolder && (
                  <span className="text-muted-foreground">
                    {' '}
                    ({t('voting.registered.proxy', { name: change.proxyHolder })})
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {missing.length > 0 && (
          <p className="text-sm break-words">
            {t('voting.registered.missing', { names: missing.join(', ') })}{' '}
            <Link
              to={`/voting/delegates?event=${list.id}`}
              className="font-semibold text-esn-cyan-text underline underline-offset-4"
            >
              {t('voting.registered.open')}
            </Link>
          </p>
        )}
        <ErrorAlert error={assign.error} />
        {canManage && changes.length > 0 && (
          <Button
            disabled={assign.isPending}
            onClick={() =>
              assign.mutate(undefined, {
                onSuccess: () => notify(t('voting.registered.done'), 'success'),
              })
            }
          >
            {t('voting.registered.assign')}
          </Button>
        )}
      </DetailDialog>
    </div>
  );
}
