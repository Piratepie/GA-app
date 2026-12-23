import type { CommunicationDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { StatisticsDialog } from '@/components/statistics/StatisticsDialog';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { RichText } from '@/components/ui/rich-text';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useArchiveCommunication, useCommunication, useDeleteCommunication } from './api';

export function CommunicationPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const errorMessage = useErrorMessage();
  const { data, error } = useCommunication(id);

  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-64 w-full" />;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/dashboard" className="inline-flex min-h-11 items-center text-sm underline">
        {t('common.backToDashboard')}
      </Link>
      <Card className="space-y-5 p-5">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight break-words">{data.name}</h1>
          <p className="text-sm text-muted-foreground">
            {formatDate(data.date, config.timezone)}
            {data.eventName && `, ${data.eventName}`}
          </p>
        </div>
        {can('dashboard.manage') && <ManagerActions communication={data} />}
        {data.imageUrl && (
          <img src={data.imageUrl} alt="" className="max-h-96 w-full rounded-lg object-cover" />
        )}
        <RichText html={data.content} />
      </Card>
    </div>
  );
}

function ManagerActions({ communication }: { communication: CommunicationDto }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = useAuth();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const archive = useArchiveCommunication(communication.id);
  const remove = useDeleteCommunication(communication.id);
  const [open, setOpen] = useState<'delete' | 'statistics' | null>(null);
  const isArchived = communication.archivedAt !== null;

  return (
    <fieldset className="flex flex-wrap gap-2" aria-label={t('dashboard.communications.manage')}>
      <Link
        to={`/communications/${communication.id}/edit`}
        className={buttonVariants({ size: 'sm', variant: 'outline' })}
      >
        {t('common.edit')}
      </Link>
      <Button
        size="sm"
        variant="outline"
        disabled={archive.isPending}
        onClick={() =>
          archive.mutate(!isArchived, { onError: (err) => notify(errorMessage(err), 'error') })
        }
      >
        {t(isArchived ? 'common.unarchive' : 'common.archive')}
      </Button>
      {can('statistics.view') && (
        <Button size="sm" variant="outline" onClick={() => setOpen('statistics')}>
          {t('statistics.title')}
        </Button>
      )}
      <Button size="sm" variant="outline" onClick={() => setOpen('delete')}>
        {t('common.delete')}
      </Button>
      <ConfirmDialog
        open={open === 'delete'}
        title={t('dashboard.deleteTitle', { name: communication.name })}
        description={t('dashboard.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onClose={() => setOpen(null)}
        onConfirm={async () => {
          await remove.mutateAsync(undefined);
          navigate('/dashboard');
        }}
      />
      {open === 'statistics' && (
        <StatisticsDialog
          entityType="COMMUNICATIONS"
          entityId={communication.id}
          onClose={() => setOpen(null)}
        />
      )}
    </fieldset>
  );
}
