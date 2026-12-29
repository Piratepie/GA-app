import type { StartingOrganisationDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';
import { ProjectorFrame, ProjectorMessage } from '@/components/layout/ProjectorFrame';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { usePageTitle } from '@/lib/usePageTitle';
import { PickFacts } from './PickFacts';
import { useStartingOrganisation } from './queries';
import { Wheel } from './StartingCountryWheel';
import { usePickReveal } from './usePickReveal';

/** For the big screen in the room. It only shows: the wheel turns when somebody picks in the app. */
export function StartingOrganisationProjectorPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [params] = useSearchParams();
  const eventId = params.get('event');
  const { data, error } = useStartingOrganisation(eventId);
  usePageTitle(t('startingCountry.title'));

  if (!eventId) return <Navigate to="/voting" replace />;
  return (
    <ProjectorFrame
      eventName={data?.event.name}
      onClose={`/voting/starting-country?event=${eventId}`}
    >
      {data ? (
        <Screen key={eventId} data={data} />
      ) : (
        <ProjectorMessage>{error ? errorMessage(error) : t('common.loading')}</ProjectorMessage>
      )}
    </ProjectorFrame>
  );
}

function Screen({ data }: { data: StartingOrganisationDto }) {
  const { t } = useTranslation();
  const { newest, isSpinning, wheel } = usePickReveal(data);
  const count = wheel.organisations.length;
  return (
    <div className="grid flex-1 items-center gap-10 lg:grid-cols-2">
      <div className="min-w-0 space-y-6">
        <h1 className="text-3xl font-semibold text-muted-foreground lg:text-4xl">
          {t('startingCountry.title')}
        </h1>
        <div aria-live="polite" className="space-y-4 text-xl lg:text-2xl">
          {isSpinning ? (
            <p className="text-4xl lg:text-6xl">{t('startingCountry.spinning')}</p>
          ) : newest ? (
            <>
              <p className="font-display text-5xl leading-tight font-bold wrap-anywhere text-accent-foreground lg:text-7xl">
                {newest.name}
              </p>
              <PickFacts pick={newest} />
            </>
          ) : (
            <p>{count > 0 ? t('startingCountry.inDraw', { count }) : t('startingCountry.empty')}</p>
          )}
        </div>
      </div>
      {count > 0 && <Wheel {...wheel} />}
    </div>
  );
}
