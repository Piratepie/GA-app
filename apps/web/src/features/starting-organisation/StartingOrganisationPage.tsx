import {
  callingOrder,
  type StartingOrganisationDto,
  type StartingOrganisationPickDto,
} from '@ga-app/shared';
import { Dices } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Button, buttonVariants } from '@/components/ui/button';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { NotLoaded } from '@/components/ui/not-loaded';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { PickAgainDialog } from './PickAgainDialog';
import { PickFacts } from './PickFacts';
import { usePickStartingOrganisation, useStartingOrganisation } from './queries';
import { Wheel } from './StartingCountryWheel';
import { usePickReveal } from './usePickReveal';

/** Which country is called first during an event. It is picked once; a new pick asks to confirm. */
export function StartingOrganisationPage() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const eventId = params.get('event');
  const { data, error } = useStartingOrganisation(eventId);

  if (!eventId) return <Navigate to="/voting" replace />;
  const toVoting = { to: state?.from ?? '/voting', label: t('nav.voting') };
  const toAgenda = { to: `/agenda?event=${eventId}`, label: t('agenda.title') };
  return (
    <Page>
      <PageHeader
        title={t('startingCountry.title')}
        // From a list that is called out, back to that list.
        back={state?.from || config.hideAgenda ? toVoting : toAgenda}
        intro={data?.event.name}
        actions={
          data?.canPick && (
            <Link
              to={`/voting/starting-country/projector?event=${eventId}`}
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('common.showOnProjector')}
            </Link>
          )
        }
      />
      {data ? <StartingCountry key={eventId} data={data} /> : <NotLoaded error={error} />}
    </Page>
  );
}

function StartingCountry({ data }: { data: StartingOrganisationDto }) {
  const { t } = useTranslation();
  const notifyError = useNotifyError();
  const { can } = useAuth();
  const pick = usePickStartingOrganisation(data.event.id);
  const [pickingAgain, setPickingAgain] = useState(false);
  const { newest, isSpinning, wheel } = usePickReveal(data);
  const count = wheel.organisations.length;

  if (count === 0) {
    return (
      <div className="space-y-4">
        <p className="max-w-prose">{t('startingCountry.empty')}</p>
        {can('organisations.manage') && (
          <Link
            to="/configurations?tab=organisations"
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('startingCountry.fillList')}
          </Link>
        )}
      </div>
    );
  }
  return (
    <>
      <div className="grid items-center gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-5">
          <div aria-live="polite" className="space-y-2">
            {isSpinning ? (
              <p className="font-display text-3xl font-semibold">{t('startingCountry.spinning')}</p>
            ) : newest ? (
              <>
                <p className="font-display text-4xl leading-tight font-bold wrap-anywhere text-accent-foreground sm:text-5xl">
                  {newest.name}
                </p>
                <PickFacts pick={newest} />
              </>
            ) : (
              <p className="font-display text-3xl font-semibold">
                {t('startingCountry.inDraw', { count })}
              </p>
            )}
          </div>
          <p className="max-w-prose">
            {t(newest && !isSpinning ? 'startingCountry.explain' : 'startingCountry.explainBefore')}
          </p>
          {data.canPick && !newest && (
            <div className="space-y-2">
              <Button
                size="lg"
                disabled={pick.isPending}
                onClick={() => pick.mutate({}, { onError: notifyError })}
              >
                <Dices className="size-5" aria-hidden="true" />
                {t('startingCountry.pick')}
              </Button>
              <p className="text-sm text-muted-foreground">{t('startingCountry.once')}</p>
            </div>
          )}
          {data.canPick && newest && !isSpinning && (
            <Button variant="outline" onClick={() => setPickingAgain(true)}>
              {t('startingCountry.again')}
            </Button>
          )}
        </div>
        <div className="mx-auto w-full max-w-sm">
          <Wheel {...wheel} />
        </div>
      </div>
      {newest && !isSpinning && <CallingOrder pick={newest} />}
      {data.picks.length > 1 && !isSpinning && <History picks={data.picks} />}
      {pickingAgain && newest && (
        <PickAgainDialog
          eventId={data.event.id}
          current={newest}
          onClose={() => setPickingAgain(false)}
        />
      )}
    </>
  );
}

/** Everybody who was in the draw, in the order in which they are called out now. */
function CallingOrder({ pick }: { pick: StartingOrganisationPickDto }) {
  const { t } = useTranslation();
  const seats = pick.organisations.map(({ code, name }) => ({
    voterIdentifier: code,
    label: name,
  }));
  return (
    <Section title={t('startingCountry.order')}>
      <ol className="columns-2 gap-x-8 sm:columns-3 lg:columns-4">
        {(callingOrder(seats, pick) ?? seats).map(({ voterIdentifier, label }, index) => (
          <li key={voterIdentifier} className="flex break-inside-avoid gap-3 py-1">
            <span className="w-6 shrink-0 text-end text-muted-foreground tabular-nums">
              {index + 1}
            </span>
            <span className="min-w-0 wrap-anywhere">{label}</span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/** More than one pick is shown to everybody, so that nobody has to wonder. */
function History({ picks }: { picks: readonly StartingOrganisationPickDto[] }) {
  const { t } = useTranslation();
  return (
    <Section title={t('startingCountry.history', { count: picks.length })}>
      <ol className="space-y-4">
        {picks.map((pick) => (
          <li key={pick.id} className="text-sm wrap-anywhere">
            <p className="text-base font-semibold">{pick.name}</p>
            <PickFacts pick={pick} />
            <DetailDialog
              title={t('startingCountry.eligibleOrganisations')}
              variant="link"
              className="w-fit px-0"
            >
              <ul className="grid list-disc gap-x-6 gap-y-1 ps-5 sm:grid-cols-2">
                {pick.organisations.map(({ code, name }) => (
                  <li key={code}>{name}</li>
                ))}
              </ul>
            </DetailDialog>
          </li>
        ))}
      </ol>
    </Section>
  );
}
