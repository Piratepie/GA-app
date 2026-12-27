import type { StartingOrganisationDto, StartingOrganisationPickDto } from '@ga-app/shared';
import { ArrowLeft, Dices } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Button, buttonVariants } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { formatDateTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { usePageTitle } from '@/lib/usePageTitle';
import { usePickStartingOrganisation, useStartingOrganisation } from './api';
import { PickAgainDialog } from './PickAgainDialog';
import { Wheel } from './Wheel';
import { wheelRotation } from './wheel';

const SPIN_MS = 7_000;
const prefersNoMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** For the big screen and for the chair at once: a pick turns the wheel on every open screen. */
export function StartingOrganisationPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const eventId = params.get('event');
  const query = useStartingOrganisation(eventId);
  usePageTitle(t('startingCountry.title'));

  if (!eventId) return <Navigate to="/voting" replace />;
  return (
    <main className="dark flex min-h-screen flex-col gap-6 bg-background p-4 text-foreground sm:p-6 lg:p-10">
      {query.data ? (
        <Screen key={eventId} data={query.data} />
      ) : (
        <h1 className="m-auto text-3xl font-bold">
          {query.error ? errorMessage(query.error) : t('common.loading')}
        </h1>
      )}
      <Button
        variant="outline"
        className="self-start"
        // Back to the quorum check or the agenda; a link that was opened directly has no way back.
        onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/voting'))}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('startingCountry.back')}
      </Button>
    </main>
  );
}

function Screen({ data }: { data: StartingOrganisationDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const { can } = useAuth();
  const pick = usePickStartingOrganisation(data.event.id);
  const [pickingAgain, setPickingAgain] = useState(false);
  const newest = data.picks[0];
  // What was picked before this screen was opened is shown at once, without turning the wheel.
  const [revealedId, setRevealedId] = useState(newest?.id);
  const [spinMs] = useState(() => (prefersNoMotion() ? 0 : SPIN_MS));
  const isSpinning = newest !== undefined && newest.id !== revealedId;

  useEffect(() => {
    if (!isSpinning) return;
    const timer = setTimeout(() => setRevealedId(newest.id), spinMs);
    return () => clearTimeout(timer);
  }, [isSpinning, newest?.id, spinMs]);

  const organisations = newest?.organisations ?? data.organisations;
  const rotation = newest
    ? wheelRotation(
        organisations.findIndex(({ code }) => code === newest.code),
        organisations.length,
        data.picks.length,
      )
    : 0;

  return (
    <div className="grid flex-1 items-center gap-8 lg:grid-cols-2">
      <div className="space-y-6 lg:order-2">
        <header className="space-y-2">
          <p className="text-lg break-words text-esn-cyan lg:text-2xl">{data.event.name}</p>
          <h1 className="text-2xl font-bold lg:text-4xl">{t('startingCountry.title')}</h1>
        </header>
        <div aria-live="polite">
          {isSpinning ? (
            <p className="text-2xl lg:text-4xl">{t('startingCountry.spinning')}</p>
          ) : newest ? (
            <div className="space-y-2">
              <p className="text-4xl font-bold break-words lg:text-7xl">{newest.name}</p>
              <p className="text-base text-muted-foreground lg:text-xl">
                {t('startingCountry.explain')}
              </p>
            </div>
          ) : (
            <p className="text-lg text-muted-foreground lg:text-2xl">
              {organisations.length > 0
                ? t('startingCountry.intro', { count: organisations.length })
                : t('startingCountry.empty')}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {data.canPick && !newest && organisations.length > 0 && (
            <Button
              size="lg"
              disabled={pick.isPending}
              onClick={() =>
                pick.mutate({}, { onError: (err) => notify(errorMessage(err), 'error') })
              }
            >
              <Dices className="h-5 w-5" aria-hidden="true" />
              {t('startingCountry.pick')}
            </Button>
          )}
          {data.canPick && newest && (
            <Button variant="outline" disabled={isSpinning} onClick={() => setPickingAgain(true)}>
              {t('startingCountry.again')}
            </Button>
          )}
          {organisations.length === 0 && can('organisations.manage') && (
            <Link
              to="/configurations?tab=organisations"
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('startingCountry.fillList')}
            </Link>
          )}
        </div>
        {newest && !isSpinning && <History picks={data.picks} />}
      </div>
      {organisations.length > 0 && (
        <Wheel organisations={organisations} rotation={rotation} spinMs={spinMs} />
      )}
      {pickingAgain && newest && (
        <PickAgainDialog
          eventId={data.event.id}
          replacesPickId={newest.id}
          onClose={() => setPickingAgain(false)}
        />
      )}
    </div>
  );
}

/** Who picked and when. More than one pick is always shown, so that nobody can wonder. */
function History({ picks }: { picks: readonly StartingOrganisationPickDto[] }) {
  const { t } = useTranslation();
  const line = (pick: StartingOrganisationPickDto) =>
    t('startingCountry.pickedBy', {
      name: pick.pickedBy ?? t('startingCountry.formerMember'),
      time: formatDateTime(pick.pickedAt),
      count: pick.organisations.length,
    });
  const [only] = picks;
  if (picks.length === 1 && only) {
    return <p className="text-sm text-muted-foreground">{line(only)}</p>;
  }
  return (
    <section aria-labelledby="pick-history" className="space-y-2 text-sm">
      <h2 id="pick-history" className="font-semibold">
        {t('startingCountry.history', { count: picks.length })}
      </h2>
      <ol className="space-y-2">
        {picks.map((pick) => (
          <li key={pick.id} className="break-words">
            <span className="font-semibold">{pick.name}</span>
            <span className="block text-muted-foreground">
              {line(pick)}
              {pick.reason && ` ${t('startingCountry.reasonWas', { reason: pick.reason })}`}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
