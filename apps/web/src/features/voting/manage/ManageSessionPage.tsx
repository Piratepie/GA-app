import type { VotingSessionDto } from '@ga-app/shared';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Skeleton } from '@/components/ui/skeleton';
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
  const deleteSession = useDeleteSession(session.id);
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

  const smallButton = (label: string, onClick: () => void): ReactNode => (
    <Button variant="outline" size="sm" className="min-h-11" onClick={onClick}>
      {label}
    </Button>
  );

  return (
    <div className="flex flex-wrap gap-2">
      <Link
        to={`/voting/${session.id}`}
        className={buttonVariants({ variant: 'outline', size: 'sm', className: 'min-h-11' })}
      >
        {t('voting.manage.memberView')}
      </Link>
      {canSetUp &&
        isEditable &&
        smallButton(t('voting.manage.editDetails'), () => setEditing(true))}
      {canSetUp &&
        smallButton(t('voting.manage.duplicate'), () => {
          void run('duplicate', (copy) => navigate(`/voting/${copy.id}/manage`));
        })}
      {canSetUp &&
        session.status !== 'OPEN' &&
        smallButton(t(session.archivedAt ? 'common.unarchive' : 'common.archive'), () => {
          void run(session.archivedAt ? 'unarchive' : 'archive');
        })}
      {can('voting.delete') && smallButton(t('common.delete'), () => setDeleting(true))}

      {editing && (
        <SessionFormDialog
          session={session}
          onClose={() => setEditing(false)}
          onSave={(input) => updateSession.mutateAsync(input as never)}
        />
      )}
      <ConfirmDialog
        open={deleting}
        title={t('voting.manage.deleteTitle')}
        description={t('voting.manage.deleteDescription', { name: session.name })}
        confirmLabel={t('common.delete')}
        destructive
        onConfirm={async () => {
          await deleteSession.mutateAsync();
          navigate('/voting');
        }}
        onClose={() => setDeleting(false)}
      />
    </div>
  );
}
