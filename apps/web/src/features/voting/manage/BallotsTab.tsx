import type { BallotInput, VotingBallotDto, VotingSessionDto } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { EditButton } from '@/components/ui/edit-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Note } from '@/components/ui/note';
import { useToast } from '@/components/ui/toast';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { BallotToRead } from '../components/BallotToRead';
import { canInVote, VotingAction } from '../domain/access';
import { useReplaceBallots } from '../queries';
import { BallotEditor } from './BallotEditor';

function toInput(ballot: VotingBallotDto): BallotInput {
  return {
    text: ballot.text,
    majorityType: ballot.majority.id,
    isApproval: ballot.isApproval,
    options: ballot.options.map((option) => option.label),
  };
}

function swap<T>(list: readonly T[], from: number, to: number): T[] {
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  if (item !== undefined) copy.splice(to, 0, item);
  return copy;
}

export function BallotsTab({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const notifyError = useNotifyError();
  const replaceBallots = useReplaceBallots(session.id);
  const { majorities } = usePublicConfig().config;
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const isLocked = session.startsAt !== null || session.resultsPublished;
  const canEdit = !isLocked && canInVote(session, VotingAction.SetUp);
  const ballots = session.ballots.map(toInput);

  const saveAll = async (next: BallotInput[]) => {
    await replaceBallots.mutateAsync(next);
    notify(t('voting.ballots.saved'), 'success');
  };
  const change = (next: BallotInput[]) => saveAll(next).catch(notifyError);
  const saveEdited = async (index: number, ballot: BallotInput) => {
    const next = [...ballots];
    next[index] = ballot;
    await saveAll(next);
    setEditingIndex(null);
  };

  const edited = editingIndex === null ? undefined : session.ballots[editingIndex];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        {isLocked ? (
          <Note>{t('voting.manage.locked')}</Note>
        ) : ballots.length === 0 ? (
          <EmptyState>{t('voting.ballots.empty')}</EmptyState>
        ) : (
          <Note>{t('voting.ballots.abstainHint')}</Note>
        )}
        {canEdit && (
          <Button onClick={() => setEditingIndex(ballots.length)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('voting.ballots.add')}
          </Button>
        )}
      </div>

      <ol className="grid items-start gap-4 empty:hidden xl:grid-cols-2">
        {session.ballots.map((ballot, index) => (
          <li key={ballot.id}>
            <BallotToRead
              ballot={ballot}
              actions={
                canEdit && (
                  <div className="flex shrink-0 gap-1 self-start">
                    <EditButton name={ballot.text} onClick={() => setEditingIndex(index)} />
                    <ActionBar
                      isInRow
                      label={ballot.text}
                      more={[
                        index > 0 && {
                          label: t('voting.ballots.moveUp'),
                          onSelect: () => void change(swap(ballots, index, index - 1)),
                          disabled: replaceBallots.isPending,
                        },
                        index < ballots.length - 1 && {
                          label: t('voting.ballots.moveDown'),
                          onSelect: () => void change(swap(ballots, index, index + 1)),
                          disabled: replaceBallots.isPending,
                        },
                        {
                          label: t('common.delete'),
                          onSelect: () => void change(ballots.filter((_, i) => i !== index)),
                          disabled: replaceBallots.isPending,
                          isDestructive: true,
                        },
                      ]}
                    />
                  </div>
                )
              }
            />
          </li>
        ))}
      </ol>

      {editingIndex !== null && (
        <BallotEditor
          isNew={!edited}
          // The settings may no longer have the majority of this ballot.
          majorities={
            !edited || majorities.some(({ id }) => id === edited.majority.id)
              ? majorities
              : [...majorities, edited.majority]
          }
          initial={
            edited
              ? toInput(edited)
              : {
                  text: '',
                  majorityType:
                    (majorities.find(({ id }) => id === 'SIMPLE') ?? majorities[0])?.id ?? '',
                  isApproval: true,
                  options: [t('voting.ballots.approve'), t('voting.ballots.reject')],
                }
          }
          onSave={(input) => saveEdited(editingIndex, input)}
          onClose={() => setEditingIndex(null)}
        />
      )}
    </div>
  );
}
