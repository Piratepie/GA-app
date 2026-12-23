import type { VotingSessionDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useAssignRegisteredVoters, useRegisteredVoters } from '../api';

/** Compares the voter list with the Voting Delegates and proxies that the GA CT confirmed. */
export function RegisteredVoters({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const { data } = useRegisteredVoters(session.id);
  const assign = useAssignRegisteredVoters(session.id);
  if (!data || data.changes.length + data.missing.length === 0) return null;
  const { changes, missing } = data;

  return (
    <Card className="space-y-3 p-5">
      <h2 className="font-semibold">{t('voting.registered.title')}</h2>
      {changes.length > 0 && (
        <>
          <p className="text-sm">{t('voting.registered.changes', { count: changes.length })}</p>
          <ul className="space-y-1 text-sm">
            {changes.map((change) => (
              <li key={change.ticketId} className="break-words">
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
        </>
      )}
      {missing.length > 0 && (
        <p className="text-sm break-words">
          {t('voting.registered.missing', { names: missing.join(', ') })}{' '}
          <Link
            to={`/voting/delegates?event=${session.eventId}`}
            className="font-semibold text-esn-cyan-text underline underline-offset-4"
          >
            {t('voting.registered.open')}
          </Link>
        </p>
      )}
      {assign.error && <Alert variant="error">{errorMessage(assign.error)}</Alert>}
      {changes.length > 0 && (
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
    </Card>
  );
}
