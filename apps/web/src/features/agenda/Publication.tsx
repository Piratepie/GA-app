import { AgendaAmendmentStatus, type AgendaDto, AgendaStage, DeadlineStatus } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useAmendments, useChangeAgenda } from './queries';

/** Whether this is the provisional or the final agenda, and since when. */
export function PublicationStrip({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  if (!agenda.publication) return null;
  const { stage, publishedAt } = agenda.publication;
  return (
    <div className="min-w-0 text-sm">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Badge variant={stage === AgendaStage.FINAL ? 'success' : 'default'}>
          {t(`agenda.publications.stages.${stage}`)}
        </Badge>
        {t('agenda.publications.publishedOn', { day: formatDate(publishedAt, config.timezone) })}
      </p>
      {stage === AgendaStage.PROVISIONAL && (
        <p className="mt-1 text-muted-foreground">{t('agenda.publications.canStillChange')}</p>
      )}
      <Link
        to={`/agenda/changes?event=${eventId}`}
        className="inline-flex min-h-11 items-center font-semibold text-esn-cyan-text underline-offset-4 hover:underline sm:pointer-fine:min-h-7"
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
  const key = deadline.status === DeadlineStatus.PAST ? 'deadlinePast' : 'deadline';
  // A calendar day, so no time zone may move it.
  const text = t(`agenda.publications.${key}.${stage}`, { day: formatDate(deadline.day, 'UTC') });
  if (deadline.status === DeadlineStatus.FAR)
    return <p className="text-sm text-muted-foreground">{text}</p>;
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
    data?.amendments.filter((amendment) => amendment.status === AgendaAmendmentStatus.SUBMITTED)
      .length ?? 0;
  const isOnlyAgenda = stage === AgendaStage.FINAL && !agenda.publication;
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
      {stage === AgendaStage.FINAL && unanswered > 0 && (
        <Alert variant="warning" className="mt-4">
          {t('agenda.amendments.unanswered', { count: unanswered })}
        </Alert>
      )}
    </ConfirmDialog>
  );
}
