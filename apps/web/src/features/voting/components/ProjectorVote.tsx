import { VotingSessionStatus, type VotingSessionSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '@/lib/dates';
import { formatClock } from '@/lib/formatClock';
import { useServerClock } from '@/lib/useServerClock';
import { countTurnout } from '../domain/turnout';
import { useSessionUpdates, useVotingSession } from '../queries';
import { Turnout } from './Turnout';

/** A clock with hours on it says less than the time itself. */
const COUNTDOWN_FROM_SECONDS = 60 * 60;

/** A vote on the big screen: that it is open, until when, and how many have voted. Never who. */
export function ProjectorVote({
  summary,
  serverNow,
  receivedAt,
}: {
  summary: VotingSessionSummaryDto;
  serverNow: string;
  /** When that time arrived here: a vote can open long after it. */
  receivedAt: number;
}) {
  const { t } = useTranslation();
  const { data } = useVotingSession(summary.id);
  useSessionUpdates(summary.id, summary.canManage);
  const session = data ?? summary;
  const headingId = `projector-vote-${summary.id}`;
  const isOpen = session.status === VotingSessionStatus.OPEN;

  return (
    <section
      aria-labelledby={headingId}
      className={
        isOpen
          ? 'space-y-6 rounded-xl border border-border bg-accent-surface p-6 lg:p-8'
          : 'space-y-4 py-5'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-4">
        <div className="min-w-0 space-y-3">
          <p className="text-2xl font-semibold text-accent-foreground">
            {t(isOpen ? 'voting.projector.open' : `voting.status.${session.status}`)}
          </p>
          <h2 id={headingId} className="text-3xl font-bold break-words lg:text-5xl">
            {session.name}
          </h2>
        </div>
        {isOpen && session.endsAt && (
          <TimeLeft
            endsAt={session.endsAt}
            timeZone={session.timezone}
            serverNow={serverNow}
            receivedAt={receivedAt}
          />
        )}
      </div>
      {/* Only who manages the vote gets every seat, so for others there is nothing to count. */}
      {isOpen && data?.canManage && <Turnout {...countTurnout(data)} isLarge />}
      {isOpen && <p className="text-2xl text-muted-foreground">{t('voting.projector.how')}</p>}
    </section>
  );
}

function TimeLeft({
  endsAt,
  timeZone,
  serverNow,
  receivedAt,
}: {
  endsAt: string;
  timeZone: string | null;
  serverNow: string;
  receivedAt: number;
}) {
  const { t } = useTranslation();
  const now = useServerClock(serverNow, receivedAt);
  const seconds = Math.max(0, Math.ceil((Date.parse(endsAt) - now) / 1000));
  if (seconds > COUNTDOWN_FROM_SECONDS) {
    return (
      <p className="text-2xl">{t('voting.closesAt', { time: formatDateTime(endsAt, timeZone) })}</p>
    );
  }
  return (
    <p className="text-2xl text-muted-foreground lg:text-right">
      {t('voting.projector.closesIn')}
      <span className="block text-4xl font-bold text-foreground tabular-nums lg:text-6xl">
        {formatClock(seconds)}
      </span>
    </p>
  );
}
