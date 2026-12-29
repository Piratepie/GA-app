import { VotingSessionStatus, VotingSessionType } from '@ga-app/shared';
import { Drama, Users, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useMatch, useSearchParams } from 'react-router';
import { useToast } from '@/components/ui/toast';
import { useVotingSession } from '@/features/voting';
import { useAuth } from '@/lib/AuthContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { speakersPath, usePracticeAction } from './queries';

const CONTROL =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-control px-2 text-sm font-semibold focus-visible:-outline-offset-2 focus-visible:outline-warning-text sm:px-3';

/**
 * On top of every page of a rehearsal, the projector included, so that nobody takes it for the real
 * GA. The space it needs is in index.css, under --rehearsal-bar.
 */
export function RehearsalBar() {
  const { t } = useTranslation();
  const { user, can } = useAuth();
  return (
    <aside
      aria-label={t('rehearsal.barLabel')}
      data-testid="rehearsal-bar"
      className="sticky top-0 z-40 flex h-(--rehearsal-bar) items-center gap-1 overflow-hidden border-b border-warning/40 bg-warning-surface px-2 text-warning-text sm:px-4"
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-control bg-esn-orange text-slate-950">
        <Drama className="size-4" aria-hidden="true" />
      </span>
      <p className="mr-auto min-w-0 truncate px-1.5 text-sm">
        <strong>{t('rehearsal.barLabel')}</strong>{' '}
        <span className="hidden md:inline">
          {t('rehearsal.barText')}
          {user && ` ${t('rehearsal.playing', { name: `${user.firstName} ${user.lastName}` })}`}
        </span>
      </p>
      {user && can('rehearsal.manage') && <PageAction />}
      {user && (
        <Link to="/auth" className={`${CONTROL} hover:bg-warning/15`}>
          <Users className="h-5 w-5 lg:hidden" aria-hidden="true" />
          <span className="sr-only lg:not-sr-only">{t('rehearsal.switch')}</span>
        </Link>
      )}
      <a href="/" className={`${CONTROL} hover:bg-warning/15`}>
        <X className="h-5 w-5 lg:hidden" aria-hidden="true" />
        <span className="sr-only lg:not-sr-only">{t('rehearsal.leave')}</span>
      </a>
    </aside>
  );
}

/** What the people that nobody plays can do on the page that is open. */
function PageAction() {
  const vote = useMatch('/voting/:id/*');
  const weights = useMatch('/voting/starting-country/*');
  const agenda = useMatch('/agenda/*');
  const now = useMatch('/now');
  const wall = useMatch('/topics/:id/live/*');
  const [params] = useSearchParams();

  if (vote?.params.id && !weights) return <VoteAction id={vote.params.id} />;
  if (agenda || now) {
    const eventId = params.get('event');
    return <ActionButton action="speak" findPath={() => speakersPath(eventId)} />;
  }
  if (wall) {
    return (
      <ActionButton action="write" findPath={async () => `/topics/${wall.params.id}/messages`} />
    );
  }
  return null;
}

function VoteAction({ id }: { id: string }) {
  const { data: session } = useVotingSession(id);
  const path = `/voting-sessions/${id}`;
  if (session?.type === VotingSessionType.ROLL_CALL && !session.resultsPublished) {
    return <ActionButton action="checkIn" findPath={async () => `${path}/check-in`} />;
  }
  if (session?.status === VotingSessionStatus.OPEN) {
    return <ActionButton action="vote" findPath={async () => `${path}/vote`} />;
  }
  return null;
}

function ActionButton({
  action,
  findPath,
}: {
  action: 'vote' | 'checkIn' | 'speak' | 'write';
  findPath: () => Promise<string>;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const notifyError = useNotifyError();
  const practice = usePracticeAction();

  const run = async () => {
    try {
      const { count } = await practice.mutateAsync(await findPath());
      notify(t(`rehearsal.done.${action}`, { count }), 'success');
    } catch (err) {
      notifyError(err);
    }
  };
  return (
    <button
      type="button"
      disabled={practice.isPending}
      onClick={() => void run()}
      aria-label={t(`rehearsal.actions.${action}`)}
      className={`${CONTROL} cursor-pointer bg-esn-orange text-slate-950 hover:bg-esn-orange/85 disabled:opacity-60`}
    >
      <span className="sm:hidden">{t(`rehearsal.actions.${action}Short`)}</span>
      <span className="hidden sm:inline">{t(`rehearsal.actions.${action}`)}</span>
    </button>
  );
}
