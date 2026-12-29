import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { type VotingSessionDto, VotingSessionStatus } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DateTimeField } from '@/components/ui/date-time-field';
import { DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useNotifyError } from '@/lib/useNotifyError';
import { PlannedTimes } from '../components/PlannedTimes';
import { canInVote, VotingAction } from '../domain/access';
import { useCancelPlan, usePlanVoting } from '../queries';

const SUGGESTED_LENGTH_MS = 30 * 60_000;

/** When the vote opens and closes by itself, and what still stands in the way of that. */
export function PlannedOpening({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const notifyError = useNotifyError();
  const cancelPlan = useCancelPlan(session.id);
  const plan = session.plannedOpening;
  if (!plan) return null;
  const isReady = session.ballots.length > 0 && session.tickets.length > 0;

  return (
    <Alert variant={isReady ? 'info' : 'warning'}>
      <div className="font-medium">
        <PlannedTimes session={session} />
      </div>
      {!isReady && <p>{t('voting.plan.notReady')}</p>}
      {session.status !== VotingSessionStatus.READY && <p>{t('voting.plan.publishes')}</p>}
      {plan.sendOpenEmail && <p>{t('voting.plan.sendsEmail')}</p>}
      {canInVote(session, VotingAction.Run) && (
        <Button
          className="mt-2"
          size="sm"
          variant="outline"
          disabled={cancelPlan.isPending}
          onClick={() =>
            cancelPlan.mutate(undefined, {
              onError: notifyError,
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
  const [open, setOpen] = useState(false);
  // Opening a draft publishes it
  if (
    !canInVote(session, VotingAction.Run) ||
    (session.status !== VotingSessionStatus.READY && !canInVote(session, VotingAction.SetUp))
  )
    return null;
  const title = t(session.plannedOpening ? 'voting.plan.change' : 'voting.plan.title');

  return (
    <BaseDialog.Root open={open} onOpenChange={setOpen}>
      <BaseDialog.Trigger render={<Button variant="outline" />}>{title}</BaseDialog.Trigger>
      <DialogContent bodyClassName="space-y-4">
        <div>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('voting.plan.hint')}</DialogDescription>
        </div>
        <PlanForm session={session} onSave={() => setOpen(false)} />
      </DialogContent>
    </BaseDialog.Root>
  );
}

function PlanForm({ session, onSave }: { session: VotingSessionDto; onSave: () => void }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const planVoting = usePlanVoting(session.id);
  const notifyError = useNotifyError();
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
        onSuccess: () => {
          notify(t('voting.plan.saved'));
          onSave();
        },
        onError: notifyError,
      },
    );
  };

  return (
    <form className="space-y-4" onSubmit={save}>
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
