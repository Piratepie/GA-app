import type { VotingSessionDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useSessionAction, useVotingResults } from '../api';
import { ResultsView } from '../components/ResultsView';
import { sessionRights } from '../permissions';
import { Step } from './Step';

/** The results, and the button that shows them to everybody. */
export function ResultsStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { canPublish, canSeeResults } = sessionRights(session);
  const results = useVotingResults(session.id, canSeeResults);
  const action = useSessionAction(session.id);
  const [publishing, setPublishing] = useState(false);

  return (
    <div className="space-y-4">
      {session.resultsPublished ? (
        <Alert variant="success">{t('voting.control.published')}</Alert>
      ) : (
        <Step
          title={t('voting.control.reviewTitle')}
          description={t(
            canSeeResults ? 'voting.control.reviewText' : 'voting.control.resultsHidden',
          )}
        >
          {canPublish && (
            <Button onClick={() => setPublishing(true)}>
              {t('voting.control.publishResults')}
            </Button>
          )}
        </Step>
      )}
      {results.isLoading && <Skeleton className="h-48 w-full" />}
      {results.error && <Alert variant="error">{errorMessage(results.error)}</Alert>}
      {results.data && <ResultsView results={results.data} />}
      <ConfirmDialog
        open={publishing}
        title={t('voting.control.publishResultsTitle')}
        description={t('voting.control.publishResultsText')}
        confirmLabel={t('voting.control.publishResults')}
        onConfirm={() => action.mutateAsync('publish-results')}
        onClose={() => setPublishing(false)}
      />
    </div>
  );
}
