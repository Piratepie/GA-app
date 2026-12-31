import type { VotingSessionDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Note } from '@/components/ui/note';
import { Skeleton } from '@/components/ui/skeleton';
import { ResultsView } from '../components/ResultsView';
import { canInVote, canSeeResults, VotingAction } from '../domain/access';
import { useSessionAction, useVotingResults } from '../queries';
import { Step } from './Step';

/** The results, and the button that shows them to everybody. */
export function ResultsStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const seesResults = canSeeResults(session);
  const results = useVotingResults(session.id, seesResults);
  const action = useSessionAction(session.id);
  const [publishing, setPublishing] = useState(false);

  return (
    <div className="space-y-4">
      {session.resultsPublished ? (
        <Note>{t('voting.control.published')}</Note>
      ) : (
        <Step
          title={t('voting.control.reviewTitle')}
          description={t(
            seesResults ? 'voting.control.reviewText' : 'voting.control.resultsHidden',
          )}
        >
          {canInVote(session, VotingAction.Publish) && (
            <Button onClick={() => setPublishing(true)}>
              {t('voting.control.publishResults')}
            </Button>
          )}
        </Step>
      )}
      {results.isLoading && <Skeleton className="h-48 w-full" />}
      <ErrorAlert error={results.error} />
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
