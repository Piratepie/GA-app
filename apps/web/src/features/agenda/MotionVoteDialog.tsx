import type { MotionDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { useCreateMotionVote, useVotesOfEvent } from './api';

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
  const votes = useVotesOfEvent(eventId);
  const createVote = useCreateMotionVote(eventId, motion);
  const [chosen, setChosen] = useState<string | null>(null);
  const sourceId = chosen ?? votes[0]?.id ?? '';
  const kind = t(`agenda.motions.kinds.${motion.kind}`);

  return (
    <ConfirmDialog
      open
      title={t('agenda.motions.voteInApp')}
      description={t(
        motion.kind === 'EXCLUDE'
          ? 'agenda.motions.secretVoteText'
          : 'agenda.motions.publicVoteText',
        { majority: t(`voting.majority.${motion.majority}`) },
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
        <Field id="motion-voters" label={t('agenda.motions.votersFrom')}>
          <Select
            id="motion-voters"
            value={sourceId}
            onChange={(event) => setChosen(event.target.value)}
          >
            {votes.map((vote) => (
              <option key={vote.id} value={vote.id}>
                {vote.name}
              </option>
            ))}
            <option value="">{t('agenda.motions.noVoters')}</option>
          </Select>
        </Field>
      </div>
    </ConfirmDialog>
  );
}
