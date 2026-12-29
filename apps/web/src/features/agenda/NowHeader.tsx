import { type AgendaDto, type AgendaItemDto, TopicType } from '@ga-app/shared';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { JoinCode } from '@/components/JoinCode';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useTopic } from '@/features/topics';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AgendaItemDialog } from './AgendaItemDialog';
import { plenaryRights } from './domain/rights';
import { ItemClock } from './ItemClock';
import type { AgendaMutation } from './queries';
import { currentAndNext } from './times';

interface Props {
  agenda: AgendaDto;
  eventId: string;
  change: AgendaMutation;
  onPropose: () => void;
}

/** Where the assembly is: the item, the one after it, and what moves it on. */
export function NowHeader({
  isSecondary,
  ...props
}: Props & {
  /** A vote has the title of the page, so the item takes less room. */
  isSecondary: boolean;
}) {
  const { t } = useTranslation();
  const { agenda, change } = props;
  const { items, event, canManage } = agenda;
  const { config } = usePublicConfig();
  const { index, current, currentTime, next, nextTime } = currentAndNext(agenda, config.timezone);
  const Heading = isSecondary ? 'h2' : 'h1';
  const facts = [
    event?.name,
    current && t('now.itemOf', { number: index + 1, total: items.length }),
    currentTime,
  ];
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 pb-2">
      <div className="min-w-0 flex-1 basis-60 space-y-1">
        <p
          className={cn(
            'text-sm wrap-anywhere text-muted-foreground',
            isSecondary && 'max-sm:hidden',
          )}
        >
          {facts.filter(Boolean).join(' · ')}
        </p>
        <Heading
          aria-live="polite"
          className={cn(
            'leading-tight font-semibold wrap-anywhere',
            isSecondary ? 'text-lg' : 'text-2xl sm:text-3xl',
          )}
        >
          {current?.title ?? t('now.noItem')}
        </Heading>
        {next && (
          <p
            className={cn(
              'wrap-anywhere',
              // During a break, this is what everybody looks for.
              !current && nextTime ? 'font-semibold' : 'text-muted-foreground',
              isSecondary && 'max-sm:hidden',
            )}
          >
            {nextTime
              ? t('agenda.upNextAt', { title: next.title, time: nextTime })
              : t('agenda.upNext', { title: next.title })}
          </p>
        )}
        {current && <ItemClock item={current} change={canManage ? change : undefined} />}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canManage && next && (
          <Button
            variant={current ? 'outline' : 'default'}
            aria-label={t(current ? 'agenda.nextItem' : 'agenda.startWith', { title: next.title })}
            disabled={change.isPending}
            onClick={() => change.mutate({ action: 'current', itemId: next.id })}
          >
            {t(current ? 'agenda.goNext' : 'agenda.start')}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
          </Button>
        )}
        <MoreActions {...props} />
      </div>
    </header>
  );
}

/** What people need now and then. Everybody has the menu, with what they may do. */
function MoreActions({ agenda, eventId, change, onPropose }: Props) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { config } = usePublicConfig();
  const [isSharing, setIsSharing] = useState(false);
  const [editing, setEditing] = useState<AgendaItemDto | null>(null);
  const { current, next } = currentAndNext(agenda, config.timezone);
  const topicId = (!config.hideQATopics && current?.topic?.name && current.topic.id) || null;
  const { data: topic } = useTopic(topicId);
  const { mayRespond, mayPropose, mayFinishItem } = plenaryRights(agenda, user?.isBanned ?? false);
  const chairActions = [
    next && { label: t('agenda.changeNextStart'), onSelect: () => setEditing(next) },
    { label: t('common.showOnProjector'), to: `/agenda/projector?event=${eventId}` },
    topic?.type === TopicType.LIVE && {
      label: t('now.projectQuestions'),
      to: `/topics/${topic.id}/live/projector`,
    },
    !config.hideVoting && {
      label: t('startingCountry.title'),
      to: `/voting/starting-country?event=${eventId}`,
    },
  ];
  return (
    <>
      <ActionBar
        align="end"
        label={t('now.title')}
        more={[
          mayRespond && {
            label: t('agenda.types.RESPONSE'),
            disabled: change.isPending,
            onSelect: () => change.mutate({ action: 'requestFloor', input: { type: 'RESPONSE' } }),
          },
          mayPropose && { label: t('agenda.motions.propose'), onSelect: onPropose },
          topicId !== null && { label: t('now.topicPage'), to: `/topics/${topicId}` },
          !config.hideProposals &&
            !!current?.proposal?.name && {
              label: t('now.proposalPage'),
              to: `/proposals/${current.proposal.id}`,
            },
          { label: t('now.share'), onSelect: () => setIsSharing(true) },
          ...(agenda.canManage ? chairActions : []),
          mayFinishItem && {
            label: t('agenda.finishItem'),
            onSelect: () => change.mutate({ action: 'current', itemId: null }),
          },
        ]}
      />
      <Dialog open={isSharing} onOpenChange={setIsSharing}>
        <DialogContent className="max-w-sm">
          <DialogTitle>{t('now.share')}</DialogTitle>
          <JoinCode
            path={`/now?event=${eventId}`}
            caption={t('now.scan')}
            className="mx-auto max-w-64"
          />
        </DialogContent>
      </Dialog>
      {editing && (
        <AgendaItemDialog eventId={eventId} item={editing} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
