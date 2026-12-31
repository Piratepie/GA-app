import { type MotionDto, MotionKind } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SelectField } from '@/components/ui/fields';
import { useCreateMotionVote, useReusableVotes } from './queries';

/** Prepares the procedural vote, with the voters of an earlier vote. The chair starts it there. */
export function MotionVoteDialog({
  eventId,
  motion,
  onClose,
}: {
  eventId: string;
  motion: MotionDto;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const votes = useReusableVotes(eventId);
  const createVote = useCreateMotionVote(eventId, motion);
  const [chosen, setChosen] = useState<string | null>(null);
  const sourceId = chosen ?? votes[0]?.id ?? '';
  const kind = t(`agenda.motions.kinds.${motion.kind}`);

  return (
    <ConfirmDialog
      open
      title={t('agenda.motions.voteInApp')}
      description={t(
        motion.kind === MotionKind.EXCLUDE
          ? 'agenda.motions.secretVoteText'
          : 'agenda.motions.publicVoteText',
        { majority: motion.majority.name },
      )}
      confirmLabel={t('common.create')}
      onConfirm={async () => {
        const session = await createVote.mutateAsync({
          name: t('agenda.motions.voteName', { kind }),
          question: [kind, motion.text].filter(Boolean).join(': '),
          options: [t('proposals.vote.for'), t('proposals.vote.against')],
          sourceId: sourceId || null,
        });
        navigate(`/voting/${session.id}/manage`);
      }}
      onClose={onClose}
    >
      <div className="mt-4">
        <SelectField
          id="motion-voters"
          label={t('agenda.motions.votersFrom')}
          value={sourceId}
          onChange={setChosen}
          options={[...votes, { id: '', name: t('agenda.motions.noVoters') }]}
        />
      </div>
    </ConfirmDialog>
  );
}
