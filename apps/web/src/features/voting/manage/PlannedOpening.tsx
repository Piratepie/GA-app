import type { VotingSessionDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DateTimeField } from '@/components/ui/date-time-field';
import { Disclosure, DisclosureList } from '@/components/ui/disclosure';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useCancelPlan, usePlanVoting } from '../api';
import { sessionRights } from '../permissions';

const SUGGESTED_LENGTH_MS = 30 * 60_000;

/** When the vote opens and closes by itself, and what still stands in the way of that. */
export function PlannedOpening({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const { config } = usePublicConfig();
  const errorMessage = useErrorMessage();
  const cancelPlan = useCancelPlan(session.id);
  const plan = session.plannedOpening;
  if (!plan) return null;
  const isReady = session.ballots.length > 0 && session.tickets.length > 0;

  return (
    <Alert variant={isReady ? 'info' : 'warning'}>
      <p className="font-medium">
        {t('voting.plan.summary', {
          start: formatDateTime(plan.startsAt, config.timezone),
          end: formatDateTime(plan.endsAt, config.timezone),
        })}
      </p>
      {!isReady && <p>{t('voting.plan.notReady')}</p>}
      {session.status !== 'READY' && <p>{t('voting.plan.publishes')}</p>}
      {plan.sendOpenEmail && <p>{t('voting.plan.sendsEmail')}</p>}
      {sessionRights(session).canRun && (
        <Button
          className="mt-2"
          size="sm"
          variant="outline"
          disabled={cancelPlan.isPending}
          onClick={() =>
            cancelPlan.mutate(undefined, {
              onError: (err) => notify(errorMessage(err), 'error'),
            })
          }
        >
          {t('voting.plan.cancel')}
        </Button>
      )}
    </Alert>
  );
}

/** Out of the way, because most votes in a plenary are started by hand. */
export function PlanOpeningRow({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const plan = session.plannedOpening;
  const { canRun, canSetUp } = sessionRights(session);
  // Opening a draft publishes it
  if (!canRun || (session.status !== 'READY' && !canSetUp)) return null;
  return (
    <DisclosureList>
      <Disclosure
        // A saved or removed plan starts with a closed row and the new times
        key={`${plan?.startsAt} ${plan?.endsAt}`}
        title={t(plan ? 'voting.plan.change' : 'voting.plan.title')}
      >
        <PlanForm session={session} />
      </Disclosure>
    </DisclosureList>
  );
}

function PlanForm({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const planVoting = usePlanVoting(session.id);
  const plan = session.plannedOpening;
  const [startsAt, setStartsAt] = useState(plan?.startsAt ?? null);
  const [chosenEnd, setChosenEnd] = useState(plan?.endsAt ?? null);
  const [sendOpenEmail, setSendOpenEmail] = useState(plan?.sendOpenEmail ?? false);
  const endsAt =
    chosenEnd ?? (startsAt && new Date(Date.parse(startsAt) + SUGGESTED_LENGTH_MS).toISOString());

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!startsAt || !endsAt) return;
    planVoting.mutate(
      { startsAt, endsAt, sendOpenEmail },
      {
        onSuccess: () => notify(t('voting.plan.saved')),
        onError: (err) => notify(errorMessage(err), 'error'),
      },
    );
  };

  return (
    <form className="space-y-4" onSubmit={save}>
      <p className="text-sm text-muted-foreground">{t('voting.plan.hint')}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <DateTimeField
          id="plan-start"
          label={t('voting.plan.opensAt')}
          value={startsAt}
          onChange={setStartsAt}
          required
        />
        <DateTimeField
          id="plan-end"
          label={t('voting.plan.closesAt')}
          value={endsAt}
          onChange={setChosenEnd}
          required
        />
      </div>
      <div className="flex items-center gap-3">
        <Switch id="plan-email" checked={sendOpenEmail} onCheckedChange={setSendOpenEmail} />
        <Label htmlFor="plan-email">{t('voting.plan.sendEmail')}</Label>
      </div>
      <Button type="submit" variant="outline" disabled={planVoting.isPending}>
        {t('voting.plan.save')}
      </Button>
    </form>
  );
}
