import type { VotingResultsDto, VotingSessionDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useCallingOrder } from '@/features/starting-organisation';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { useSaveImmediateResults, useVotingResults } from '../api';
import { sessionRights } from '../permissions';
import { CurrentQuorum } from './CurrentQuorum';
import { ResultsStep } from './ResultsStep';
import { ABSTAIN, type SeatChoiceMap, SeatChoices } from './SeatChoices';

type Counts = Record<string, Record<string, string>>;

function countsFrom(results: VotingResultsDto): Counts {
  return Object.fromEntries(
    results.ballots.map((ballot) => [
      ballot.ballotId,
      {
        ...Object.fromEntries(
          ballot.options.map((option) => [option.optionId, String(option.weight)]),
        ),
        [ABSTAIN]: String(ballot.abstainWeight),
      },
    ]),
  );
}

function seatChoicesFrom(results: VotingResultsDto): Record<string, SeatChoiceMap> {
  return Object.fromEntries(
    results.ballots.map((ballot) => [
      ballot.ballotId,
      Object.fromEntries(
        Object.entries(ballot.seatChoices ?? {}).map(([seat, option]) => [seat, option ?? ABSTAIN]),
      ),
    ]),
  );
}

/** Entering the counts of a show of hands, or who raised a hand for what. */
export function ImmediateTab({ session }: { session: VotingSessionDto }) {
  const isCounting = sessionRights(session).canRun && !session.resultsPublished;
  return isCounting ? <Counting session={session} /> : <ResultsStep session={session} />;
}

function Counting({ session }: { session: VotingSessionDto }) {
  const errorMessage = useErrorMessage();
  const results = useVotingResults(session.id, true);

  if (results.isLoading) return <Skeleton className="h-48 w-full" />;
  if (!results.data) return <Alert variant="error">{errorMessage(results.error)}</Alert>;
  return (
    <div className="space-y-4">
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
  const errorMessage = useErrorMessage();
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

  const countOf = (ballotId: string, key: string) => Number(counts[ballotId]?.[key] || 0);
  const sumOf = (ballotId: string) =>
    Object.keys(counts[ballotId] ?? {}).reduce((sum, key) => sum + countOf(ballotId, key), 0);
  const presentWeight = session.tickets
    .filter((ticket) => present.has(ticket.id))
    .reduce((sum, ticket) => sum + ticket.weight, 0);

  // Seats can be removed on the Voters tab while this count is still open.
  const isSeat = (id: string) => session.tickets.some((ticket) => ticket.id === id);
  const seatChoicesOf = (ballotId: string) =>
    Object.fromEntries(
      Object.entries(seatChoices[ballotId] ?? {})
        .filter(([seat]) => isSeat(seat))
        .map(([seat, option]) => [seat, option === ABSTAIN ? null : option]),
    );

  const save = async (publish: boolean) => {
    await saveResults.mutateAsync({
      publish,
      // Per seat, the server marks everybody with a choice as taking part.
      participantSeatIds: isPerSeat ? [] : [...present].filter(isSeat),
      ballotCounts: session.ballots.map((ballot) => ({
        ballotId: ballot.id,
        ...(isPerSeat ? { seatChoices: seatChoicesOf(ballot.id) } : {}),
        optionWeights: Object.fromEntries(
          ballot.options.map((option) => [option.id, countOf(ballot.id, option.id)]),
        ),
        abstainWeight: countOf(ballot.id, ABSTAIN),
      })),
    });
    markSaved();
  };

  const saveDraft = async () => {
    try {
      await save(false);
      notify(t('voting.immediate.draftSaved'), 'success');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const changePresent = (change: (prev: ReadonlySet<string>) => ReadonlySet<string>) => {
    markChanged();
    setPresent(change);
  };
  const toggleSeat = (seatId: string) =>
    changePresent((prev) => {
      const next = new Set(prev);
      if (!next.delete(seatId)) next.add(seatId);
      return next;
    });

  if (session.ballots.length === 0) {
    return <Alert variant="info">{t('voting.immediate.noBallots')}</Alert>;
  }

  return (
    <div className="space-y-4">
      {session.tickets.length > 0 && (
        <div className="flex items-center gap-3">
          <Switch id="count-per-seat" checked={isPerSeat} onCheckedChange={setIsPerSeat} />
          <Label htmlFor="count-per-seat">{t('voting.immediate.perSeat')}</Label>
        </div>
      )}
      {session.tickets.length > 0 && isPerSeat && notice}
      {session.tickets.length > 0 && !isPerSeat && (
        <Card className="p-5">
          <details>
            <summary className="flex min-h-9 cursor-pointer items-center font-medium">
              {t('voting.immediate.participants', {
                present: present.size,
                total: session.tickets.length,
                weight: presentWeight,
              })}
            </summary>
            <div className="mt-3 flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  changePresent(() => new Set(session.tickets.map((ticket) => ticket.id)))
                }
              >
                {t('voting.immediate.all')}
              </Button>
              <Button variant="outline" size="sm" onClick={() => changePresent(() => new Set())}>
                {t('voting.immediate.none')}
              </Button>
            </div>
            <ul className="mt-3 grid gap-1 sm:grid-cols-2">
              {session.tickets.map((ticket) => (
                <li key={ticket.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-primary"
                      checked={present.has(ticket.id)}
                      onChange={() => toggleSeat(ticket.id)}
                    />
                    <span className="min-w-0 break-words">
                      {ticket.label}
                      {session.isWeighted && ` (${ticket.weight})`}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </details>
        </Card>
      )}

      {session.ballots.map((ballot) => (
        <Card key={ballot.id} className="space-y-3 p-5">
          <h2 className="font-semibold break-words whitespace-pre-wrap text-foreground">
            {ballot.text}
          </h2>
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
            <>
              {[...ballot.options, { id: ABSTAIN, label: t('voting.abstain') }].map((option) => {
                const inputId = `count-${ballot.id}-${option.id}`;
                return (
                  <div key={option.id} className="flex items-center justify-between gap-3">
                    <label htmlFor={inputId} className="min-w-0 text-sm break-words">
                      {option.label}
                    </label>
                    <Input
                      id={inputId}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      className="w-32 text-right"
                      value={counts[ballot.id]?.[option.id] ?? '0'}
                      onInput={markChanged}
                      onChange={(event) =>
                        setCounts((prev) => ({
                          ...prev,
                          [ballot.id]: { ...prev[ballot.id], [option.id]: event.target.value },
                        }))
                      }
                    />
                  </div>
                );
              })}
              <p
                className={
                  sumOf(ballot.id) > results.totalSessionWeight
                    ? 'text-sm font-semibold text-red-800'
                    : 'text-sm text-muted-foreground'
                }
              >
                {t('voting.immediate.sum', {
                  sum: sumOf(ballot.id),
                  total: results.totalSessionWeight,
                })}
              </p>
            </>
          )}
        </Card>
      ))}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" disabled={saveResults.isPending} onClick={() => void saveDraft()}>
          {t('voting.immediate.saveDraft')}
        </Button>
        {sessionRights(session).canPublish && (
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
