import type { AgendaDto, MotionDto, UpdateMotionInput } from '@ga-app/shared';
import { Megaphone } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Disclosure } from '@/components/ui/disclosure';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import type { useChangeAgenda } from './api';
import { RespondButton } from './Floor';
import { MotionAuthor } from './MotionAuthor';
import { MotionDialog } from './MotionDialog';
import { MotionVoteDialog } from './MotionVoteDialog';

type Change = ReturnType<typeof useChangeAgenda>;

const FRAME =
  'space-y-3 rounded-xl border-2 border-amber-700 bg-amber-50 p-4 text-amber-950 sm:p-5';

/** One that waits for the chair. Only the chair and its author have something to do with it. */
export function WaitingMotion({
  motion,
  agenda,
  change,
}: {
  motion: MotionDto;
  agenda: AgendaDto;
  change: Change;
}) {
  const { t } = useTranslation();
  return (
    <div className={FRAME}>
      <p className="text-sm font-semibold">{t('agenda.motions.waitingNow')}</p>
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
    </div>
  );
}

/** For what goes before the speakers' list: a response, or a procedural proposal. */
export function OtherWaysRow({ agenda, change }: { agenda: AgendaDto; change: Change }) {
  const { t } = useTranslation();
  const [proposing, setProposing] = useState(false);
  const { waiting, handled } = agenda.motions;
  // The chair and the author have these at the top of the page.
  const others = agenda.canManage ? [] : waiting.filter((motion) => !motion.isOwn);
  const mayPropose =
    agenda.canManage || (agenda.canPropose && !waiting.some((motion) => motion.isOwn));

  return (
    <Disclosure
      title={t(mayPropose ? 'agenda.otherWays' : 'agenda.respond')}
      fact={waiting.length > 0 && t('agenda.motions.waiting', { count: waiting.length })}
    >
      <div className="space-y-4">
        <RespondButton agenda={agenda} change={change} />
        {mayPropose && (
          <Button variant="outline" className="w-full" onClick={() => setProposing(true)}>
            <Megaphone className="h-5 w-5" aria-hidden="true" />
            {t('agenda.motions.propose')}
          </Button>
        )}
        {others.length > 0 && (
          <MotionList
            label={t('agenda.motions.waiting', { count: others.length })}
            motions={others}
          />
        )}
        {handled.length > 0 && <MotionList label={t('agenda.motions.handled')} motions={handled} />}
      </div>
      {proposing && (
        <MotionDialog agenda={agenda} change={change} onClose={() => setProposing(false)} />
      )}
    </Disclosure>
  );
}

function MotionList({ label, motions }: { label: string; motions: MotionDto[] }) {
  const { t } = useTranslation();
  return (
    <div>
      <h3 className="text-sm font-semibold text-muted-foreground">{label}</h3>
      <ul className="divide-y divide-border">
        {motions.map((motion) => (
          <li key={motion.id} className="flex items-start justify-between gap-3 py-2">
            <MotionText motion={motion} />
            {(motion.status === 'ADOPTED' || motion.status === 'REJECTED') && (
              <Badge variant={motion.status === 'ADOPTED' ? 'success' : 'secondary'}>
                {t(`agenda.motions.status.${motion.status}`)}
              </Badge>
            )}
          </li>
        ))}
      </ul>
    </div>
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
  change: Change;
}) {
  const { t } = useTranslation();
  const isVoting = motion.status === 'VOTING';
  const { votingSession } = motion;
  return (
    <div className={FRAME} aria-live="polite">
      <p className="text-sm font-semibold">
        {t(isVoting ? 'agenda.motions.votingNow' : 'agenda.motions.openNow')}
      </p>
      <MotionText motion={motion} />
      {!isVoting && motion.kind !== 'EXCLUDE' && (
        <p>{t('agenda.motions.objections', { count: motion.objectionCount })}</p>
      )}
      {motion.objectors.length > 0 && (
        <p className="text-sm break-words">{motion.objectors.join(', ')}</p>
      )}
      {(isVoting || motion.needsVote) && (
        <p className="text-sm">
          {t('agenda.motions.majority', { majority: t(`voting.majority.${motion.majority}`) })}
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
        {!canManage && canPropose && !motion.isOwn && !isVoting && motion.kind !== 'EXCLUDE' && (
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
  change: Change;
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
      {motion.status === 'OPEN' && !motion.needsVote && (
        <Button disabled={change.isPending} onClick={() => update('ADOPTED')}>
          {t('agenda.motions.noObjections')}
        </Button>
      )}
      {motion.status === 'VOTING' && (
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
          variant={motion.status === 'OPEN' && motion.needsVote ? 'default' : 'outline'}
          disabled={change.isPending}
          onClick={() => setCreatingVote(true)}
        >
          {t('agenda.motions.voteInApp')}
        </Button>
      )}
      {motion.status === 'OPEN' && (
        <Button variant="outline" disabled={change.isPending} onClick={() => update('VOTING')}>
          {t(motion.kind === 'EXCLUDE' ? 'agenda.motions.votePaper' : 'agenda.motions.voteHands')}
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

function DismissButton({ motion, change }: { motion: MotionDto; change: Change }) {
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

function WithdrawButton({ motion, change }: { motion: MotionDto; change: Change }) {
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
