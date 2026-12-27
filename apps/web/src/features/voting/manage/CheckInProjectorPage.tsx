import { ROLL_CALL_QR_WINDOW_SECONDS } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ProjectorFrame, ProjectorMessage } from '@/components/layout/ProjectorFrame';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { usePageTitle } from '@/lib/usePageTitle';
import { useRollCallQr, useVotingSession } from '../api';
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
        <div className="m-auto flex flex-col items-center gap-6 text-center">
          <h1 className="text-4xl font-bold break-words lg:text-6xl">{session.name}</h1>
          <CheckInCode qr={qr.data} />
          <p className="text-lg text-muted-foreground lg:text-2xl">
            {t('voting.rollCall.qrHint', { seconds: ROLL_CALL_QR_WINDOW_SECONDS })}
          </p>
        </div>
      ) : (
        <ProjectorMessage>{problem ? errorMessage(problem) : t('common.loading')}</ProjectorMessage>
      )}
    </ProjectorFrame>
  );
}
