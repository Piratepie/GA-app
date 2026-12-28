import type { AgendaDto, AgendaStage } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useAmendments, useChangeAgenda } from './api';

/** Whether this is the provisional or the final agenda, and since when. */
export function PublicationStrip({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  if (!agenda.publication) return null;
  const { stage, publishedAt } = agenda.publication;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface p-4">
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-center gap-2">
          <Badge variant={stage === 'FINAL' ? 'success' : 'default'}>
            {t(`agenda.publications.stages.${stage}`)}
          </Badge>
          {t('agenda.publications.publishedOn', { day: formatDate(publishedAt, config.timezone) })}
        </p>
        {stage === 'PROVISIONAL' && (
          <p className="text-sm text-muted-foreground">{t('agenda.publications.canStillChange')}</p>
        )}
      </div>
      <Link
        to={`/agenda/changes?event=${eventId}`}
        className={buttonVariants({ variant: 'outline' })}
      >
        {t('agenda.publications.versions')}
      </Link>
    </div>
  );
}

/** Tells the team until when the next agenda can go out. It never blocks anything. */
export function PublicationDeadline({ agenda }: { agenda: AgendaDto }) {
  const { t } = useTranslation();
  const { stage, deadline } = agenda.nextPublication ?? {};
  if (!stage || !deadline) return null;
  const key = deadline.status === 'PAST' ? 'deadlinePast' : 'deadline';
  // A calendar day, so no time zone may move it.
  const text = t(`agenda.publications.${key}.${stage}`, { day: formatDate(deadline.day, 'UTC') });
  if (deadline.status === 'FAR') return <p className="text-sm text-muted-foreground">{text}</p>;
  return <Alert variant="warning">{text}</Alert>;
}

export function PublishDialog({
  agenda,
  eventId,
  stage,
  onClose,
}: {
  agenda: AgendaDto;
  eventId: string;
  stage: AgendaStage;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const { data } = useAmendments(eventId);
  const unanswered =
    data?.amendments.filter((amendment) => amendment.status === 'SUBMITTED').length ?? 0;
  const isOnlyAgenda = stage === 'FINAL' && !agenda.publication;
  return (
    <ConfirmDialog
      open
      title={t(`agenda.publications.publish.${stage}`)}
      description={t(
        isOnlyAgenda ? 'agenda.publications.dialogOnly' : `agenda.publications.dialog.${stage}`,
      )}
      confirmLabel={t(`agenda.publications.publish.${stage}`)}
      onConfirm={() => change.mutateAsync({ action: 'publish', input: { stage } })}
      onClose={onClose}
    >
      {stage === 'FINAL' && unanswered > 0 && (
        <Alert variant="warning" className="mt-4">
          {t('agenda.amendments.unanswered', { count: unanswered })}
        </Alert>
      )}
    </ConfirmDialog>
  );
}
