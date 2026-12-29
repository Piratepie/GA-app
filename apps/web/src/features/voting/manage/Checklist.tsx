import type { VotingSessionDto } from '@ga-app/shared';
import { CircleAlert, CircleCheck, CircleDashed, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { type CheckState, checkVote } from '../domain/checks';
import { CurrentQuorum } from './CurrentQuorum';
import { Step } from './Step';

const ICONS = {
  ok: { icon: CircleCheck, color: 'text-success' },
  missing: { icon: CircleDashed, color: 'text-danger' },
  warning: { icon: CircleAlert, color: 'text-warning-text' },
} as const satisfies Record<CheckState, object>;

/** What the vote already has, and what is still missing with the way to solve it. */
export function Checklist({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const checks = checkVote(session);
  const isReady = checks.every(({ state }) => state !== 'missing');
  const Thumb = isReady ? ThumbsUp : ThumbsDown;
  return (
    <Step
      title={
        <span className="flex items-center gap-2">
          <Thumb
            className={cn('size-5 shrink-0', isReady ? 'text-success' : 'text-danger')}
            aria-hidden="true"
          />
          {t(isReady ? 'voting.checks.ready' : 'voting.checks.notReady')}
        </span>
      }
    >
      <ul className="space-y-2.5">
        {checks.map(({ id, state, count, tab }) => {
          const { icon: Icon, color } = ICONS[state];
          return (
            <li key={id} className="flex items-start gap-3">
              <Icon className={cn('mt-0.5 size-5 shrink-0', color)} aria-hidden="true" />
              <div className={cn('min-w-0', state !== 'ok' && 'font-semibold')}>
                {t(`voting.checks.${id}.${state}`, { count })}
                {state !== 'ok' && tab && (
                  <Link
                    to={`?tab=${tab}`}
                    replace
                    className={buttonVariants({ variant: 'link', className: 'flex w-fit' })}
                  >
                    {t(`voting.checks.fix.${tab}`)}
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <CurrentQuorum session={session} />
    </Step>
  );
}
