import { type AgendaDto, AgendaStage, DeadlineStatus } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { formatDate, formatWeekday } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';

/** Who can see the agenda, and which one it is. A hidden one is a draft again, also after it was out. */
export function AgendaStateBadge({ agenda }: { agenda: AgendaDto }) {
  const { t } = useTranslation();
  if (!agenda.isPublished) return <Badge variant="warning">{t('agenda.draft')}</Badge>;
  const stage = agenda.publication?.stage;
  if (!stage) return agenda.canManage && <Badge variant="success">{t('agenda.published')}</Badge>;
  return (
    <Badge variant={stage === AgendaStage.FINAL ? 'success' : 'default'}>
      {t(`agenda.publications.stages.${stage}`)}
    </Badge>
  );
}

/** One line below the title: since when people see it, what changed, and what the team has to do. */
export function AgendaState({
  agenda,
  eventId,
  numOfChanges,
  historyLink,
}: {
  agenda: AgendaDto;
  eventId: string;
  /** Since it was published. Only for the team. */
  numOfChanges: number;
  historyLink: string;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { event: currentEvent } = useCurrentEvent();
  const { isPublished, canManage, publication, nextPublication } = agenda;
  const { stage, deadline } = nextPublication ?? {};
  const facts: [key: string, fact: ReactNode][] = [];
  if (!isPublished) facts.push(['draft', t('agenda.draftNotice')]);
  if (isPublished && publication) {
    const day = formatDate(publication.publishedAt, config.timezone);
    facts.push(['published', t('agenda.publications.publishedOn', { day })]);
  }
  if (isPublished && numOfChanges > 0) {
    facts.push([
      'changes',
      <Link
        key="changes"
        to={historyLink}
        className="font-semibold text-esn-cyan-text underline-offset-4 hover:underline"
      >
        {t('agenda.changes.count', { count: numOfChanges })}
      </Link>,
    ]);
  }
  if (stage && deadline) {
    const key = deadline.status === DeadlineStatus.PAST ? 'deadlinePast' : 'deadline';
    facts.push([
      'deadline',
      <span
        key="deadline"
        className={deadline.status === DeadlineStatus.FAR ? '' : 'font-semibold text-warning'}
      >
        {t(`agenda.publications.${key}.${stage}`, { day: formatWeekday(deadline.day, 'UTC') })}
      </span>,
    ]);
  }
  if (isPublished && canManage && currentEvent && currentEvent.id !== eventId) {
    facts.push(['other', t('agenda.otherEventFirst', { name: currentEvent.name })]);
  }
  return facts.map(([key, fact], index) => (
    <span key={key}>
      {index > 0 && ' · '}
      {fact}
    </span>
  ));
}
