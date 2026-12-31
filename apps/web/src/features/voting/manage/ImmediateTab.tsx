import type { VotingResultsDto, VotingSessionDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { Label } from '@/components/ui/label';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useCallingOrder } from '@/features/starting-organisation';
import { useNotifyError } from '@/lib/useNotifyError';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { canInVote, VotingAction } from '../domain/access';
import {
  type Counts,
  countPerSeat,
  countsFrom,
  countTogether,
  seatChoicesFrom,
} from '../domain/handCount';
import { useSaveImmediateResults, useVotingResults } from '../queries';
import { BallotCounts } from './BallotCounts';
import { CurrentQuorum } from './CurrentQuorum';
import { ResultsStep } from './ResultsStep';
import { SeatChoices } from './SeatChoices';

/** Entering the counts of a show of hands, or who raised a hand for what. */
export function ImmediateTab({ session }: { session: VotingSessionDto }) {
  const isCounting = canInVote(session, VotingAction.Run) && !session.resultsPublished;
  return isCounting ? <Counting session={session} /> : <ResultsStep session={session} />;
}

function Counting({ session }: { session: VotingSessionDto }) {
  const results = useVotingResults(session.id, true);

  if (!results.data) return <NotLoaded error={results.error} className="h-48" />;
  return (
    <div className="space-y-5">
      <CurrentQuorum session={session} />
      <CountForm
        // Start over when the ballots themselves were edited, not on every background refresh.
        key={session.ballots.map((ballot) => ballot.id).join()}
        session={session}
        results={results.data}
      />
    </div>
  );
}

function CountForm({ session, results }: { session: VotingSessionDto; results: VotingResultsDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const notifyError = useNotifyError();
  const { markChanged, markSaved } = useUnsavedGuard();
  const saveResults = useSaveImmediateResults(session.id);
  const [counts, setCounts] = useState<Counts>(() => countsFrom(results));
  const [present, setPresent] = useState<ReadonlySet<string>>(
    () => new Set(session.tickets.filter((ticket) => ticket.presentAt).map((ticket) => ticket.id)),
  );
  const [seatChoices, setSeatChoices] = useState(() => seatChoicesFrom(results));
  const [isPerSeat, setIsPerSeat] = useState(() =>
    results.ballots.some((ballot) => ballot.seatChoices),
  );
  const [publishing, setPublishing] = useState(false);
  const { seats, notice } = useCallingOrder(session);

  const save = async (publish: boolean) => {
    await saveResults.mutateAsync({
      publish,
      ...(isPerSeat ? countPerSeat(session, seatChoices) : countTogether(session, counts, present)),
    });
    markSaved();
  };

  const saveDraft = async () => {
    try {
      await save(false);
      notify(t('voting.immediate.draftSaved'), 'success');
    } catch (err) {
      notifyError(err);
    }
  };

  const changePresent = (seatIds: ReadonlySet<string>) => {
    markChanged();
    setPresent(seatIds);
  };

  if (session.ballots.length === 0) {
    return <Alert variant="info">{t('voting.immediate.noBallots')}</Alert>;
  }

  return (
    <div className="space-y-6">
      {session.tickets.length > 0 && (
        <CountMode
          session={session}
          isPerSeat={isPerSeat}
          present={present}
          onChangeMode={setIsPerSeat}
          onChangePresent={changePresent}
        />
      )}
      {session.tickets.length > 0 && isPerSeat && notice}

      <div className="grid items-start gap-x-14 gap-y-8 lg:grid-cols-2">
        {session.ballots.map((ballot) => (
          <section key={ballot.id} className="space-y-3">
            <h2 className="text-lg font-semibold break-words whitespace-pre-wrap">{ballot.text}</h2>
            {isPerSeat ? (
              <SeatChoices
                ballot={ballot}
                seats={seats}
                isWeighted={session.isWeighted}
                choices={seatChoices[ballot.id] ?? {}}
                onChange={(choices) => {
                  markChanged();
                  setSeatChoices((prev) => ({ ...prev, [ballot.id]: choices }));
                }}
              />
            ) : (
              <BallotCounts
                ballot={ballot}
                counts={counts[ballot.id] ?? {}}
                maxWeight={results.totalSessionWeight}
                onChange={(optionId, count) => {
                  markChanged();
                  setCounts((prev) => ({
                    ...prev,
                    [ballot.id]: { ...prev[ballot.id], [optionId]: count },
                  }));
                }}
              />
            )}
          </section>
        ))}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" disabled={saveResults.isPending} onClick={() => void saveDraft()}>
          {t('voting.immediate.saveDraft')}
        </Button>
        {canInVote(session, VotingAction.Publish) && (
          <Button disabled={saveResults.isPending} onClick={() => setPublishing(true)}>
            {t('voting.immediate.savePublish')}
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={publishing}
        title={t('voting.control.publishResultsTitle')}
        description={t('voting.control.publishResultsText')}
        confirmLabel={t('voting.immediate.savePublish')}
        onConfirm={() => save(true)}
        onClose={() => setPublishing(false)}
      />
    </div>
  );
}

/** Hands counted together or seat by seat, and who takes part. */
function CountMode({
  session,
  isPerSeat,
  present,
  onChangeMode,
  onChangePresent,
}: {
  session: VotingSessionDto;
  isPerSeat: boolean;
  present: ReadonlySet<string>;
  onChangeMode: (isPerSeat: boolean) => void;
  onChangePresent: (seatIds: ReadonlySet<string>) => void;
}) {
  const { t } = useTranslation();
  const presentWeight = session.tickets
    .filter((ticket) => present.has(ticket.id))
    .reduce((sum, ticket) => sum + ticket.weight, 0);
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
      <div className="flex min-h-11 items-center gap-3">
        <Switch id="count-per-seat" checked={isPerSeat} onCheckedChange={onChangeMode} />
        <Label htmlFor="count-per-seat">{t('voting.immediate.perSeat')}</Label>
      </div>
      {!isPerSeat && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-sm text-muted-foreground tabular-nums">
            {t('voting.immediate.participantCount', {
              present: present.size,
              total: session.tickets.length,
              weight: presentWeight,
            })}
          </p>
          <ParticipantsDialog session={session} present={present} onChange={onChangePresent} />
        </div>
      )}
    </div>
  );
}

/** Who takes part, for a count that is not per seat. */
function ParticipantsDialog({
  session,
  present,
  onChange,
}: {
  session: VotingSessionDto;
  present: ReadonlySet<string>;
  onChange: (seatIds: ReadonlySet<string>) => void;
}) {
  const { t } = useTranslation();
  const toggle = (seatId: string) => {
    const next = new Set(present);
    if (!next.delete(seatId)) next.add(seatId);
    onChange(next);
  };
  return (
    <DetailDialog title={t('voting.immediate.participants')} label={t('voting.immediate.choose')}>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange(new Set(session.tickets.map((ticket) => ticket.id)))}
        >
          {t('voting.immediate.all')}
        </Button>
        <Button variant="outline" size="sm" onClick={() => onChange(new Set())}>
          {t('voting.immediate.none')}
        </Button>
      </div>
      <ul>
        {session.tickets.map((ticket) => (
          <li key={ticket.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-primary"
                checked={present.has(ticket.id)}
                onChange={() => toggle(ticket.id)}
              />
              <span className="min-w-0 break-words">
                {ticket.label}
                {session.isWeighted && ` (${ticket.weight})`}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </DetailDialog>
  );
}
