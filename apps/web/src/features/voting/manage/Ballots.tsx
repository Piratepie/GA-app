import type { BallotInput, VotingBallotDto, VotingSessionDto } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { EditButton } from '@/components/ui/edit-button';
import { EmptyState } from '@/components/ui/empty-state';
import { ListControls, RowActions } from '@/components/ui/rows';
import { useToast } from '@/components/ui/toast';
import { useNotifyError } from '@/lib/useNotifyError';
import { ballotList } from '../components/BallotOption';
import { BallotToRead } from '../components/BallotToRead';
import { useReplaceBallots } from '../queries';
import { useVotingAccess } from '../useVotingAccess';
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

/** The questions of a vote, which can change until it opens. */
export function Ballots({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const notifyError = useNotifyError();
  const replaceBallots = useReplaceBallots(session.id);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const { canManage } = useVotingAccess();
  const canEdit = canManage && session.startsAt === null;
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
    <section aria-label={t('voting.ballots.title')}>
      {canEdit && (
        <ListControls>
          <Button
            variant={ballots.length === 0 ? 'default' : 'outline'}
            onClick={() => setEditingIndex(ballots.length)}
          >
            {t('voting.ballots.add')}
            <Plus className="size-4" aria-hidden="true" />
          </Button>
        </ListControls>
      )}
      {ballots.length === 0 && (
        <EmptyState>
          {t(canEdit ? 'voting.ballots.empty' : 'voting.open.questions.missing')}
        </EmptyState>
      )}
      <div className={ballotList}>
        {session.ballots.map((ballot, index) => (
          <BallotToRead
            key={ballot.id}
            ballot={ballot}
            actions={
              canEdit && (
                <RowActions>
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
                </RowActions>
              )
            }
          />
        ))}
      </div>

      {editingIndex !== null && (
        <BallotEditor
          isNew={!edited}
          initial={
            edited
              ? toInput(edited)
              : {
                  text: '',
                  majorityType: 'SIMPLE',
                  isApproval: true,
                  options: [t('voting.ballots.approve'), t('voting.ballots.reject')],
                }
          }
          onSave={(input) => saveEdited(editingIndex, input)}
          onClose={() => setEditingIndex(null)}
        />
      )}
    </section>
  );
}
