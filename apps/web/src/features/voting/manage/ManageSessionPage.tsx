import type { VotingSessionDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { BackLink } from '@/components/layout/BackLink';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import {
  type SessionAction,
  useDeleteSession,
  useSessionAction,
  useSessionUpdates,
  useUpdateSession,
  useVotingSession,
} from '../api';
import { SessionStatusBadge, SessionTypeBadge } from '../components/SessionBadges';
import { sessionRights } from '../permissions';
import { AttendanceTab } from './AttendanceTab';
import { BallotsTab } from './BallotsTab';
import { ControlTab } from './ControlTab';
import { ImmediateTab } from './ImmediateTab';
import { SessionFormDialog } from './SessionFormDialog';
import { VotersTab } from './VotersTab';

export function ManageSessionPage() {
  const { id = '' } = useParams();
  const errorMessage = useErrorMessage();
  const query = useVotingSession(id);
  useSessionUpdates(id, query.data?.canManage === true);

  if (query.isLoading) return <Skeleton className="h-64 w-full" />;
  if (!query.data) return <Alert variant="error">{errorMessage(query.error)}</Alert>;
  if (!query.data.canManage) return <Navigate to={`/voting/${id}`} replace />;
  return <ManageSession session={query.data} />;
}

function ManageSession({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const mainTab = {
    FORM_PUBLIC: { label: t('voting.tabs.control'), content: <ControlTab session={session} /> },
    FORM_SECRET: { label: t('voting.tabs.control'), content: <ControlTab session={session} /> },
    IMMEDIATE: { label: t('voting.tabs.count'), content: <ImmediateTab session={session} /> },
    ROLL_CALL: { label: t('voting.tabs.attendance'), content: <AttendanceTab session={session} /> },
  }[session.type];
  const tabs = ['main', ...(session.type === 'ROLL_CALL' ? [] : ['ballots']), 'voters'];
  const [params, setParams] = useSearchParams();
  const wanted = params.get('tab') ?? '';
  const tab = tabs.includes(wanted) ? wanted : 'main';

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <BackLink to="/voting">{t('voting.back')}</BackLink>
        <div className="flex flex-wrap gap-2">
          <SessionStatusBadge status={session.status} />
          <SessionTypeBadge type={session.type} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight break-words text-foreground">
          {session.name}
        </h1>
        <SessionActions session={session} />
      </header>

      <Tabs
        value={tab}
        onValueChange={(next) => setParams(next === 'main' ? {} : { tab: next }, { replace: true })}
      >
        <TabsList>
          <TabsTrigger value="main">{mainTab.label}</TabsTrigger>
          {session.type !== 'ROLL_CALL' && (
            <TabsTrigger value="ballots">{t('voting.tabs.ballots')}</TabsTrigger>
          )}
          <TabsTrigger value="voters">{t('voting.tabs.voters')}</TabsTrigger>
        </TabsList>
        {/* A count that is not saved yet survives a look at the voters. */}
        <TabsContent value="main" keepMounted={session.type === 'IMMEDIATE'}>
          {mainTab.content}
        </TabsContent>
        {session.type !== 'ROLL_CALL' && (
          <TabsContent value="ballots">
            <BallotsTab session={session} />
          </TabsContent>
        )}
        <TabsContent value="voters">
          <VotersTab session={session} />
        </TabsContent>
      </Tabs>
    </div>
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
    session.type === 'IMMEDIATE' ||
    session.status === 'ENDED' ||
    session.status === 'PUBLISHED' ||
    session.tickets.some((ticket) => ticket.votedAt || ticket.presentAt);

  return (
    <ConfirmDialog
      open
      title={t('voting.manage.deleteTitle')}
      description={t(
        mayHaveVotes ? 'voting.manage.deleteVotesDescription' : 'voting.manage.deleteDescription',
        { name: session.name },
      )}
      confirmLabel={t('common.delete')}
      destructive
      disabled={mayHaveVotes && !agreed}
      onConfirm={async () => {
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
    </ConfirmDialog>
  );
}

function SessionActions({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { canSetUp } = sessionRights(session);
  const { notify } = useToast();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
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
      notify(errorMessage(err), 'error');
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
            session.status !== 'OPEN' && {
              label: t(session.archivedAt ? 'common.unarchive' : 'common.archive'),
              onSelect: () => void run(session.archivedAt ? 'unarchive' : 'archive'),
            },
          can('voting.delete') &&
            session.status !== 'OPEN' && {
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
          <Button variant="outline" onClick={() => setEditing(true)}>
            {t('voting.manage.editDetails')}
          </Button>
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
