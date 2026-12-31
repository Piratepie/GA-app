import type { VotingResultsDto, VotingSessionDto } from '@ga-app/shared';
import { CircleCheck, Megaphone, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { NotLoaded } from '@/components/ui/not-loaded';
import { cn } from '@/lib/cn';
import { ResultsView } from '../components/ResultsView';
import { addsUp } from '../domain/countCheck';
import { isOnForm } from '../domain/session';
import { countTurnout } from '../domain/turnout';
import { useSessionAction, useVotingResults } from '../queries';
import { useVotingAccess } from '../useVotingAccess';
import { Step } from './Step';

/** After a vote: the results, whether the count is right, and the button that shows them to all. */
export function ResultsStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { canManage } = useVotingAccess();
  const { data: results, error } = useVotingResults(session.id, true);
  const action = useSessionAction(session.id);
  const [publishing, setPublishing] = useState(false);

  return (
    <div className="space-y-6">
      {!session.resultsPublished && (
        <Step
          title={t(canManage ? 'voting.control.reviewTitle' : 'voting.control.notPublishedTitle')}
          description={t('voting.control.reviewText')}
        >
          {canManage && (
            <Button onClick={() => setPublishing(true)}>
              {t('voting.control.publishResults')}
              <Megaphone className="size-4" aria-hidden="true" />
            </Button>
          )}
        </Step>
      )}
      {!results && <NotLoaded error={error} className="h-48" />}
      {results && isOnForm(session) && <CountCheck session={session} results={results} />}
      {results && <ResultsView results={results} />}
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

/** For scrutineers and auditors: the seats that voted next to the votes in the ballots. */
function CountCheck({
  session,
  results,
}: {
  session: VotingSessionDto;
  results: VotingResultsDto;
}) {
  const { t } = useTranslation();
  const isRight = addsUp(results);
  const Icon = isRight ? CircleCheck : TriangleAlert;
  return (
    <div className="flex items-start gap-3 text-sm">
      <Icon
        className={cn('mt-0.5 size-5 shrink-0', isRight ? 'text-success' : 'text-danger')}
        aria-hidden="true"
      />
      <div>
        <p className="font-semibold">{t(isRight ? 'voting.count.right' : 'voting.count.wrong')}</p>
        <p className="text-muted-foreground">
          {t('voting.control.turnout', countTurnout(session))}.{' '}
          {t(isRight ? 'voting.count.rightText' : 'voting.count.wrongText', {
            count: results.castWeight,
          })}
        </p>
      </div>
    </div>
  );
}
