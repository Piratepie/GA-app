import { type VotingSessionDto, VotingSessionStatus, VotingSessionType } from '@ga-app/shared';
import { Archive, Copy, Eye, Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { ActionBar } from '@/components/ui/action-bar';
import { buttonVariants } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { EditButton } from '@/components/ui/edit-button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { TabSet } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { useNotifyError } from '@/lib/useNotifyError';
import { usePageTab } from '@/lib/usePageTab';
import { VoteInfo } from '../components/VoteInfo';
import { VotePage } from '../components/VotePage';
import { isOnForm, isOver, type SessionAction } from '../domain/session';
import {
  useDeleteSession,
  useSessionAction,
  useSessionUpdates,
  useUpdateSession,
  useVotingSession,
} from '../queries';
import { useVotingAccess } from '../useVotingAccess';
import { VotersTab } from '../voters/VotersTab';
import { Attendance } from './Attendance';
import { Ballots } from './Ballots';
import { HandCount } from './HandCount';
import { OpenStep } from './OpenStep';
import { ResultsStep } from './ResultsStep';
import { RunningVote } from './RunningVote';
import { SessionFormDialog } from './SessionFormDialog';
import { CannotVote, StillToVote } from './StillToVote';

/** Where the GA CT runs a vote, and scrutineers and auditors check it. */
export function ManageSessionPage() {
  const { id = '' } = useParams();
  const { canCheck } = useVotingAccess();
  const query = useVotingSession(id);
  useSessionUpdates(id, canCheck);

  if (!canCheck) return <Navigate to={`/voting/${id}`} replace />;
  if (!query.data) return <PageNotLoaded error={query.error} />;
  return <ManageSession session={query.data} />;
}

function ManageSession({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { canManage } = useVotingAccess();
  const hasBallots = session.type !== VotingSessionType.ROLL_CALL;
  // The order of the app before this one. It opens on what there is to do now.
  const tabs = [
    {
      id: 'general',
      label: t('voting.tabs.general'),
      content: (
        <Middle>
          <VoteInfo session={session} />
        </Middle>
      ),
    },
    ...(hasBallots
      ? [
          {
            id: 'questions',
            label: t('voting.ballots.title'),
            count: session.ballots.length,
            content: (
              <Middle>
                <Ballots session={session} />
              </Middle>
            ),
          },
        ]
      : []),
    {
      id: 'voters',
      label: t('voting.tabs.voters'),
      count: session.tickets.length,
      content: <VotersTab session={session} />,
    },
    {
      id: 'main',
      label: t(currentTabKey(session)),
      content: <CurrentStep session={session} />,
      // A count that is not saved yet survives a look at the voters.
      keepMounted: true,
    },
  ];
  const [tab, openTab] = usePageTab(tabs, 'main');

  return (
    <VotePage session={session} actions={<SessionActions session={session} />}>
      {!canManage && <p className="text-sm text-muted-foreground">{t('voting.manage.checking')}</p>}
      <TabSet tabs={tabs} value={tab} onValueChange={openTab} />
    </VotePage>
  );
}

/** One column in the middle of the page. Only the lists of seats need all of it. */
function Middle({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-3xl">{children}</div>;
}

function currentTabKey(session: VotingSessionDto): string {
  if (session.type === VotingSessionType.ROLL_CALL) return 'voting.tabs.rollCall';
  if (isOver(session)) return 'voting.results.title';
  return session.status === VotingSessionStatus.OPEN ? 'voting.tabs.running' : 'voting.tabs.start';
}

/** What there is to do now: open the vote, follow it, or publish its results. */
function CurrentStep({ session }: { session: VotingSessionDto }) {
  if (isOver(session))
    return (
      <Middle>
        <ResultsStep session={session} />
      </Middle>
    );
  if (session.status !== VotingSessionStatus.OPEN)
    return (
      <Middle>
        <OpenStep session={session} />
      </Middle>
    );
  if (session.type === VotingSessionType.ROLL_CALL) return <Attendance session={session} />;
  if (!isOnForm(session)) return <HandCount session={session} />;
  return (
    <Middle>
      <RunningVote session={session}>
        <StillToVote session={session} />
        <CannotVote session={session} />
      </RunningVote>
    </Middle>
  );
}

/** Votes are part of the record of the GA, so deleting them takes one more step. */
function DeleteSessionDialog({
  session,
  onClose,
}: {
  session: VotingSessionDto;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const deleteSession = useDeleteSession(session.id);
  const [agreed, setAgreed] = useState(false);
  const mayHaveVotes = session.startsAt !== null;

  return (
    <DeleteDialog
      title={t('voting.manage.deleteTitle')}
      description={t(
        mayHaveVotes ? 'voting.manage.deleteVotesDescription' : 'voting.manage.deleteDescription',
        { name: session.name },
      )}
      disabled={mayHaveVotes && !agreed}
      onDelete={async () => {
        await deleteSession.mutateAsync();
        navigate('/voting');
      }}
      onClose={onClose}
    >
      {mayHaveVotes && (
        <div className="mt-4 flex items-center gap-3">
          <Switch id="delete-agreed" checked={agreed} onCheckedChange={setAgreed} />
          <Label htmlFor="delete-agreed">{t('voting.manage.deleteAgree')}</Label>
        </div>
      )}
    </DeleteDialog>
  );
}

function SessionActions({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { canManage } = useVotingAccess();
  const { notify } = useToast();
  const navigate = useNavigate();
  const notifyError = useNotifyError();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const updateSession = useUpdateSession(session.id);
  const action = useSessionAction(session.id);
  // People are voting. A roll call or a show of hands can still be thrown away.
  const isRunning = isOnForm(session) && session.status === VotingSessionStatus.OPEN;

  const run = async (name: SessionAction, onDone?: (result: VotingSessionDto) => void) => {
    try {
      const result = await action.mutateAsync(name);
      notify(t('voting.manage.done'), 'success');
      onDone?.(result);
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <>
      <ActionBar
        label={t('voting.manage.actions')}
        isInRow
        more={
          canManage
            ? [
                {
                  label: t('voting.manage.duplicate'),
                  icon: Copy,
                  onSelect: () =>
                    void run('duplicate', (copy) => navigate(`/voting/${copy.id}/manage`)),
                },
                !isRunning && {
                  label: t(session.archivedAt ? 'common.unarchive' : 'common.archive'),
                  icon: Archive,
                  onSelect: () => void run(session.archivedAt ? 'unarchive' : 'archive'),
                },
                !isRunning && {
                  label: t('common.delete'),
                  icon: Trash2,
                  onSelect: () => setDeleting(true),
                  isDestructive: true,
                },
              ]
            : []
        }
      >
        <Link to={`/voting/${session.id}`} className={buttonVariants({ variant: 'outline' })}>
          <Eye className="size-4" aria-hidden="true" />
          {t('voting.manage.memberView')}
        </Link>
        {canManage && !session.startsAt && (
          <EditButton label={t('voting.manage.editDetails')} onClick={() => setEditing(true)} />
        )}
      </ActionBar>
      {editing && (
        <SessionFormDialog
          session={session}
          onClose={() => setEditing(false)}
          onSave={({ type: _type, isWeighted: _isWeighted, ...input }) =>
            updateSession.mutateAsync(input)
          }
        />
      )}
      {deleting && <DeleteSessionDialog session={session} onClose={() => setDeleting(false)} />}
    </>
  );
}
