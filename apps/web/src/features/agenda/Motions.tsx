import {
  type AgendaDto,
  type MotionDto,
  MotionKind,
  MotionStatus,
  type UpdateMotionInput,
} from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { MotionAuthor } from './MotionAuthor';
import { MotionVoteDialog } from './MotionVoteDialog';
import type { AgendaMutation } from './queries';

/** Something people do now and then: a quiet line that starts at the edge of the text. */
export const menuRow = '-ms-3 max-w-full justify-start px-3 text-start whitespace-normal';

/** One that waits for the chair. Only the chair and its author have something to do with it. */
export function WaitingMotion({
  motion,
  agenda,
  change,
}: {
  motion: MotionDto;
  agenda: AgendaDto;
  change: AgendaMutation;
}) {
  const { t } = useTranslation();
  return (
    <section aria-label={t(`agenda.motions.kinds.${motion.kind}`)} className="space-y-3 pt-4">
      <MotionText motion={motion} />
      <div className="flex flex-wrap gap-2">
        {agenda.canManage && (
          <>
            <Button
              disabled={change.isPending || agenda.motions.open !== null}
              onClick={() =>
                change.mutate({ action: 'updateMotion', id: motion.id, input: { status: 'OPEN' } })
              }
            >
              {t('agenda.motions.takeUp')}
            </Button>
            <DismissButton motion={motion} change={change} />
          </>
        )}
        {motion.isOwn && <WithdrawButton motion={motion} change={change} />}
      </div>
    </section>
  );
}

/** What others proposed, and what became of the proposals about this item. */
export function OtherMotions({ agenda }: { agenda: AgendaDto }) {
  const { t } = useTranslation();
  const { waiting, handled } = agenda.motions;
  // Who handles them, and the author, have these in the main part.
  const others = agenda.canManage ? [] : waiting.filter((motion) => !motion.isOwn);
  return (
    <div className="flex flex-col items-start empty:hidden">
      {others.length > 0 && (
        <DetailDialog
          title={t('agenda.motions.waiting', { count: others.length })}
          variant="ghost"
          className={menuRow}
        >
          <MotionList motions={others} />
        </DetailDialog>
      )}
      {handled.length > 0 && (
        <DetailDialog title={t('agenda.motions.handled')} variant="ghost" className={menuRow}>
          <MotionList motions={handled} />
        </DetailDialog>
      )}
    </div>
  );
}

function MotionList({ motions }: { motions: MotionDto[] }) {
  const { t } = useTranslation();
  return (
    <ul>
      {motions.map((motion) => (
        <li key={motion.id} className="flex items-start justify-between gap-3 py-2">
          <MotionText motion={motion} />
          {(motion.status === MotionStatus.ADOPTED || motion.status === MotionStatus.REJECTED) && (
            <Badge variant={motion.status === MotionStatus.ADOPTED ? 'success' : 'secondary'}>
              {t(`agenda.motions.status.${motion.status}`)}
            </Badge>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The one the assembly deals with now. */
export function OpenMotion({
  eventId,
  motion,
  canManage,
  canPropose,
  change,
}: {
  eventId: string;
  motion: MotionDto;
  canManage: boolean;
  canPropose: boolean;
  change: AgendaMutation;
}) {
  const { t } = useTranslation();
  const isVoting = motion.status === MotionStatus.VOTING;
  const { votingSession } = motion;
  return (
    <div className="space-y-3">
      <h2 className="font-sans text-sm font-semibold text-accent-foreground">
        {t(isVoting ? 'agenda.motions.votingNow' : 'agenda.motions.openNow')}
      </h2>
      <MotionText motion={motion} />
      {!isVoting && motion.kind !== MotionKind.EXCLUDE && (
        <p>{t('agenda.motions.objections', { count: motion.objectionCount })}</p>
      )}
      {motion.objectors.length > 0 && (
        <p className="text-sm break-words">{motion.objectors.join(', ')}</p>
      )}
      {(isVoting || motion.needsVote) && (
        <p className="text-sm">
          {t('agenda.motions.majority', { majority: motion.majority.name })}
        </p>
      )}
      {votingSession?.name && (
        <Link
          to={canManage ? `/voting/${votingSession.id}/manage` : `/voting/${votingSession.id}`}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('agenda.motions.toVote')}
        </Link>
      )}
      <div className="flex flex-wrap gap-2">
        {canManage && <ChairSteps eventId={eventId} motion={motion} change={change} />}
        {!canManage &&
          canPropose &&
          !motion.isOwn &&
          !isVoting &&
          motion.kind !== MotionKind.EXCLUDE && (
            <Button
              variant="outline"
              disabled={change.isPending}
              onClick={() =>
                change.mutate({
                  action: 'object',
                  id: motion.id,
                  isObjecting: !motion.hasObjected,
                })
              }
            >
              {t(motion.hasObjected ? 'agenda.motions.takeBack' : 'agenda.motions.object')}
            </Button>
          )}
        {motion.isOwn && !isVoting && <WithdrawButton motion={motion} change={change} />}
      </div>
    </div>
  );
}

/** The next step for the chair: no objections, or a vote, and then what came out of it. */
function ChairSteps({
  eventId,
  motion,
  change,
}: {
  eventId: string;
  motion: MotionDto;
  change: AgendaMutation;
}) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const [creatingVote, setCreatingVote] = useState(false);
  const update = (status: UpdateMotionInput['status']) =>
    change.mutate({ action: 'updateMotion', id: motion.id, input: { status } });
  const canCreateVote =
    !motion.votingSession && !config.hideVoting && can('voting.create') && can('voting.setup');

  return (
    <>
      {motion.status === MotionStatus.OPEN && !motion.needsVote && (
        <Button disabled={change.isPending} onClick={() => update('ADOPTED')}>
          {t('agenda.motions.noObjections')}
        </Button>
      )}
      {motion.status === MotionStatus.VOTING && (
        <>
          <Button disabled={change.isPending} onClick={() => update('ADOPTED')}>
            {t('agenda.motions.adopted')}
          </Button>
          <Button variant="outline" disabled={change.isPending} onClick={() => update('REJECTED')}>
            {t('agenda.motions.rejected')}
          </Button>
        </>
      )}
      {canCreateVote && (
        <Button
          variant={motion.status === MotionStatus.OPEN && motion.needsVote ? 'default' : 'outline'}
          disabled={change.isPending}
          onClick={() => setCreatingVote(true)}
        >
          {t('agenda.motions.voteInApp')}
        </Button>
      )}
      {motion.status === MotionStatus.OPEN && (
        <Button variant="outline" disabled={change.isPending} onClick={() => update('VOTING')}>
          {t(
            motion.kind === MotionKind.EXCLUDE
              ? 'agenda.motions.votePaper'
              : 'agenda.motions.voteHands',
          )}
        </Button>
      )}
      <DismissButton motion={motion} change={change} />
      {creatingVote && (
        <MotionVoteDialog
          eventId={eventId}
          motion={motion}
          onClose={() => setCreatingVote(false)}
        />
      )}
    </>
  );
}

function DismissButton({ motion, change }: { motion: MotionDto; change: AgendaMutation }) {
  const { t } = useTranslation();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={change.isPending}
      onClick={() =>
        change.mutate({ action: 'updateMotion', id: motion.id, input: { status: 'DISMISSED' } })
      }
    >
      {t('agenda.motions.dismiss')}
    </Button>
  );
}

function WithdrawButton({ motion, change }: { motion: MotionDto; change: AgendaMutation }) {
  const { t } = useTranslation();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={change.isPending}
      onClick={() => change.mutate({ action: 'withdrawMotion', id: motion.id })}
    >
      {t('agenda.motions.withdraw')}
    </Button>
  );
}

function MotionText({ motion }: { motion: MotionDto }) {
  const { t } = useTranslation();
  return (
    <div className="min-w-0 break-words">
      <p className="font-semibold">{t(`agenda.motions.kinds.${motion.kind}`)}</p>
      {motion.text && <p className="whitespace-pre-wrap">{motion.text}</p>}
      <MotionAuthor motion={motion} className="text-sm" />
    </div>
  );
}
