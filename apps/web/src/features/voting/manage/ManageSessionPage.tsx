import { type VotingSessionDto, VotingSessionStatus, VotingSessionType } from '@ga-app/shared';
import { useState } from 'react';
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
import { useAuth } from '@/lib/AuthContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { usePageTab } from '@/lib/usePageTab';
import { VotePage } from '../components/VotePage';
import { canInVote, VotingAction } from '../domain/access';
import { isOver, type SessionAction } from '../domain/session';
import {
  useDeleteSession,
  useSessionAction,
  useSessionUpdates,
  useUpdateSession,
  useVotingSession,
} from '../queries';
import { AttendanceTab } from './AttendanceTab';
import { BallotsTab } from './BallotsTab';
import { ControlTab } from './ControlTab';
import { DetailsTab } from './DetailsTab';
import { ImmediateTab } from './ImmediateTab';
import { RoleNote } from './RoleNote';
import { SessionFormDialog } from './SessionFormDialog';
import { VotersTab } from './VotersTab';

export function ManageSessionPage() {
  const { id = '' } = useParams();
  const query = useVotingSession(id);
  useSessionUpdates(id, query.data?.canManage === true);

  if (!query.data) return <PageNotLoaded error={query.error} />;
  if (!query.data.canManage) return <Navigate to={`/voting/${id}`} replace />;
  return <ManageSession session={query.data} />;
}

function ManageSession({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const control = {
    label: t(`voting.tabs.${session.status}`),
    content: <ControlTab session={session} />,
  };
  const main = {
    FORM_PUBLIC: control,
    FORM_SECRET: control,
    // A count that is not saved yet survives a look at the voters.
    IMMEDIATE: {
      label: t('voting.tabs.count'),
      content: <ImmediateTab session={session} />,
      keepMounted: true,
    },
    ROLL_CALL: { label: t('voting.tabs.attendance'), content: <AttendanceTab session={session} /> },
  }[session.type];
  const ballots = {
    id: 'ballots',
    label: t('voting.tabs.ballots'),
    count: session.ballots.length,
    content: <BallotsTab session={session} />,
  };
  const tabs = [
    { id: 'main', ...main },
    ...(session.type === VotingSessionType.ROLL_CALL ? [] : [ballots]),
    {
      id: 'voters',
      label: t('voting.tabs.voters'),
      count: session.tickets.length,
      content: <VotersTab session={session} />,
    },
    { id: 'details', label: t('voting.tabs.details'), content: <DetailsTab session={session} /> },
  ];
  const [tab, openTab] = usePageTab(tabs);

  return (
    <VotePage
      session={session}
      actions={<SessionActions session={session} />}
      intro={<RoleNote session={session} />}
    >
      <TabSet tabs={tabs} value={tab} onValueChange={openTab} />
    </VotePage>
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
  // The count of a show of hands is only known in its own tab
  const mayHaveVotes =
    session.type === VotingSessionType.IMMEDIATE ||
    isOver(session) ||
    session.tickets.some((ticket) => ticket.votedAt || ticket.presentAt);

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
  const { can } = useAuth();
  const canSetUp = canInVote(session, VotingAction.SetUp);
  const { notify } = useToast();
  const navigate = useNavigate();
  const notifyError = useNotifyError();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const updateSession = useUpdateSession(session.id);
  const action = useSessionAction(session.id);
  const isEditable = !session.startsAt && !session.resultsPublished;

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
        more={[
          canSetUp && {
            label: t('voting.manage.duplicate'),
            onSelect: () => void run('duplicate', (copy) => navigate(`/voting/${copy.id}/manage`)),
          },
          canSetUp &&
            session.status !== VotingSessionStatus.OPEN && {
              label: t(session.archivedAt ? 'common.unarchive' : 'common.archive'),
              onSelect: () => void run(session.archivedAt ? 'unarchive' : 'archive'),
            },
          can('voting.delete') &&
            session.status !== VotingSessionStatus.OPEN && {
              label: t('common.delete'),
              onSelect: () => setDeleting(true),
              isDestructive: true,
            },
        ]}
      >
        <Link to={`/voting/${session.id}`} className={buttonVariants({ variant: 'outline' })}>
          {t('voting.manage.memberView')}
        </Link>
        {canSetUp && isEditable && (
          <EditButton label={t('voting.manage.editDetails')} onClick={() => setEditing(true)} />
        )}
      </ActionBar>
      {editing && (
        <SessionFormDialog
          session={session}
          onClose={() => setEditing(false)}
          onSave={(input) => updateSession.mutateAsync(input as never)}
        />
      )}
      {deleting && <DeleteSessionDialog session={session} onClose={() => setDeleting(false)} />}
    </>
  );
}
