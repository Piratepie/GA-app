import { ROLL_CALL_QR_WINDOW_SECONDS } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ProjectorFrame, ProjectorMessage } from '@/components/layout/ProjectorFrame';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { usePageTitle } from '@/lib/usePageTitle';
import { useRollCallQr, useVotingSession } from '../queries';
import { CheckInCode } from './CheckInCode';

/** The code of a roll call for the whole room. */
export function CheckInProjectorPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { data: session, error } = useVotingSession(id);
  const qr = useRollCallQr(id);
  const event = useEventOptions().find((option) => option.id === session?.eventId);
  usePageTitle(session?.name ?? t('voting.rollCall.checkInTitle'));
  const problem = error ?? qr.error;

  return (
    <ProjectorFrame eventName={event?.name} onClose={`/voting/${id}/manage`}>
      {session && qr.data && !problem ? (
        <div className="m-auto grid w-full max-w-5xl items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-10">
          <h1 className="font-display text-center text-4xl font-bold wrap-anywhere lg:col-start-1 lg:row-start-1 lg:self-end lg:text-left lg:text-6xl">
            {session.name}
          </h1>
          <div className="min-w-0 text-center lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <CheckInCode qr={qr.data} />
          </div>
          <p className="max-w-prose text-center text-2xl text-muted-foreground lg:col-start-1 lg:row-start-2 lg:self-start lg:text-left">
            {t('voting.rollCall.qrHint', { seconds: ROLL_CALL_QR_WINDOW_SECONDS })}
          </p>
        </div>
      ) : (
        <ProjectorMessage>{problem ? errorMessage(problem) : t('common.loading')}</ProjectorMessage>
      )}
    </ProjectorFrame>
  );
}
