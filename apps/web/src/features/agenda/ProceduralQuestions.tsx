import {
  type AgendaAmendmentDto,
  type AgendaAmendmentListDto,
  type AgendaDto,
  formatUserOrigin,
} from '@ga-app/shared';
import { ArrowRight, Hand } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EventSwitcher } from '@/components/layout/EventSwitcher';
import { ActionBar } from '@/components/ui/action-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Cell, RowActions, Rows, rowLink } from '@/components/ui/rows';
import { Segments } from '@/components/ui/segments';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { formatDateTime, formatMoment } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useLinkedElement } from '@/lib/useLinkedElement';
import { type ProceduralQuestion, proceduralQuestions } from './domain/questions';
import { AnswerDialog, AskProceduralDialog } from './QuestionDialogs';
import { useChangeAmendments } from './queries';

const BADGE = {
  SUBMITTED: 'warning',
  ANSWERED: 'default',
  DISCUSSED: 'default',
  ACCEPTED: 'success',
  DECLINED: 'secondary',
  WITHDRAWN: 'secondary',
  COMPLETED: 'secondary',
} as const;

const COLUMNS = 'lg:grid-cols-[minmax(0,1fr)_11rem_10rem_6.5rem]';
const COLUMNS_WITH_ACTIONS = 'lg:grid-cols-[minmax(0,1fr)_11rem_10rem_6.5rem_6.5rem]';

/** A longer text is hard to read when all of it is bold. */
const MAX_BOLD_LENGTH = 160;

/** Every procedural question of the event: those about the agenda, and those from its topics. */
export function ProceduralQuestions({
  agenda,
  eventId,
  list,
  onAsked,
}: {
  agenda: AgendaDto;
  eventId: string;
  list: AgendaAmendmentListDto;
  onAsked: () => void;
}) {
  const { t } = useTranslation();
  const [shows, setShows] = useState<'all' | 'open'>('all');
  const all = proceduralQuestions(list);
  const open = all.filter(({ isOpen }) => isOpen);
  const questions = shows === 'open' ? open : all;
  useLinkedElement('amendment', true);
  const { canManage } = agenda;
  const hasActions =
    canManage || list.amendments.some(({ isOwn, status }) => isOwn && status === 'SUBMITTED');
  return (
    <section aria-label={t('agenda.amendments.title')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-3">
        <EventSwitcher event={agenda.event} />
        {all.length > 0 && (
          <Segments
            label={t('agenda.amendments.show')}
            value={shows}
            options={[
              { id: 'all', label: t('agenda.amendments.all'), count: all.length },
              { id: 'open', label: t('agenda.amendments.open'), count: open.length },
            ]}
            onChange={setShows}
          />
        )}
        {canManage && (
          <div className="sm:ms-auto">
            <AskProcedural agenda={agenda} eventId={eventId} list={list} onAsked={onAsked} />
          </div>
        )}
      </div>
      {questions.length === 0 && (
        <EmptyState>
          {t(all.length === 0 ? 'agenda.amendments.empty' : 'agenda.amendments.noneOpen')}
        </EmptyState>
      )}
      <Rows
        items={questions}
        columns={hasActions ? COLUMNS_WITH_ACTIONS : COLUMNS}
        names={[
          t('agenda.amendments.columns.question'),
          t('agenda.amendments.columns.about'),
          t('agenda.amendments.columns.by'),
          t('agenda.amendments.columns.status'),
        ]}
      >
        {(question) => (
          <QuestionCells
            question={question}
            actions={
              question.amendment ? (
                <QuestionActions
                  amendment={question.amendment}
                  eventId={eventId}
                  canManage={canManage}
                />
              ) : (
                canManage && question.isOpen && <InTopic />
              )
            }
          />
        )}
      </Rows>
    </section>
  );
}

/** What somebody asked, about what, who and when, and what became of it. */
function QuestionCells({
  question: { state, isOpen, amendment, post },
  actions,
}: {
  question: ProceduralQuestion;
  actions: ReactNode;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { id, user, createdAt, isOwn } = amendment ?? post;
  const origin = formatUserOrigin(user, config.usersOriginDisplay);
  return (
    <>
      <div className="min-w-0 max-lg:order-2 max-lg:basis-full">
        <h3
          id={`amendment-${id}`}
          tabIndex={-1}
          className={cn(
            'font-sans text-base wrap-anywhere whitespace-pre-wrap',
            !isOpen && 'text-muted-foreground',
            isOpen &&
              (post ? post.summary : amendment.text).length <= MAX_BOLD_LENGTH &&
              'font-semibold',
          )}
        >
          {post ? (
            <Link to={`/topics/${post.topic.id}?post=${id}`} className={rowLink}>
              {post.summary}
            </Link>
          ) : (
            amendment.text
          )}
        </h3>
        {post?.text && (
          <p className="line-clamp-2 text-sm wrap-anywhere text-muted-foreground">{post.text}</p>
        )}
        {amendment?.answer && (
          <p className="mt-1 border-s-2 border-border ps-3 text-sm wrap-anywhere whitespace-pre-wrap text-muted-foreground">
            {t('agenda.amendments.answer', { answer: amendment.answer })}
          </p>
        )}
      </div>
      <div className="contents max-lg:*:order-3">
        <Cell>
          {post
            ? t('agenda.amendments.fromTopic', { name: post.topic.name })
            : (amendment.itemTitle ?? t('agenda.amendments.changeAgenda'))}
        </Cell>
        <Cell>
          <span className="font-medium text-foreground">{user.name}</span>
          {isOwn && ` (${t('topics.you')})`}
          <span className="lg:block">
            <span className="lg:hidden">{' · '}</span>
            {origin && `${origin} · `}
            <time dateTime={createdAt} title={formatDateTime(createdAt, config.timezone)}>
              {formatMoment(createdAt, config.timezone)}
            </time>
          </span>
        </Cell>
      </div>
      <div className="max-lg:order-1">
        <Badge variant={BADGE[state]} isLive={state === 'DISCUSSED'}>
          {t(`agenda.amendments.status.${state}`)}
        </Badge>
      </div>
      {/* On a phone beside the state, so that they take no line of their own. */}
      <div className="empty:hidden max-lg:order-1 max-lg:ms-auto">{actions}</div>
    </>
  );
}

/** The team answers this one in the topic, which the whole row opens. */
function InTopic() {
  const { t } = useTranslation();
  return (
    <span className="flex items-center justify-end gap-1 text-sm font-semibold text-accent-foreground">
      {t('agenda.amendments.openTopic')}
      <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
    </span>
  );
}

/** The team answers, and whoever asked it can take it back until then. */
function QuestionActions({
  amendment,
  eventId,
  canManage,
}: {
  amendment: AgendaAmendmentDto;
  eventId: string;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const change = useChangeAmendments(eventId);
  const [open, setOpen] = useState<'answer' | 'withdraw' | null>(null);
  const { id, status, isOwn, user } = amendment;
  const isWaiting = status === 'SUBMITTED';
  const canAnswer = canManage && status !== 'WITHDRAWN';
  const close = () => setOpen(null);
  if (!canAnswer && !(isOwn && isWaiting)) return null;
  return (
    <>
      <RowActions>
        <ActionBar
          isInRow
          label={user.name}
          more={[
            canAnswer &&
              !isWaiting && {
                label: t('agenda.amendments.changeAnswer'),
                onSelect: () => setOpen('answer'),
              },
            isOwn &&
              isWaiting && {
                label: t('agenda.amendments.withdraw'),
                isDestructive: true,
                onSelect: () => setOpen('withdraw'),
              },
          ]}
        >
          {canAnswer && isWaiting && (
            <Button
              variant="outline"
              size="sm"
              aria-label={t('agenda.amendments.respondTo', { name: user.name })}
              onClick={() => setOpen('answer')}
            >
              {t('agenda.amendments.respond')}
            </Button>
          )}
        </ActionBar>
      </RowActions>
      {open === 'answer' && (
        <AnswerDialog amendment={amendment} eventId={eventId} onClose={close} />
      )}
      <ConfirmDialog
        open={open === 'withdraw'}
        title={t('agenda.amendments.withdraw')}
        description={t('agenda.amendments.withdrawText')}
        confirmLabel={t('agenda.amendments.withdraw')}
        destructive
        onConfirm={() => change.mutateAsync({ action: 'withdraw', id })}
        onClose={close}
      />
    </>
  );
}

/** For whoever may ask procedural questions. It does not matter what the assembly is doing. */
export function AskProcedural({
  agenda,
  eventId,
  list,
  onAsked,
}: {
  agenda: AgendaDto;
  eventId: string;
  list: AgendaAmendmentListDto;
  /** To show the question that somebody just asked. */
  onAsked: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [isAsking, setIsAsking] = useState(false);
  if (!list.canPropose && !isAsking) return null;
  return (
    <>
      <Button variant="procedural" onClick={() => setIsAsking(true)}>
        {t('agenda.amendments.propose')}
        <Hand className="size-4" aria-hidden="true" />
      </Button>
      {isAsking && (
        <AskProceduralDialog
          agenda={agenda}
          eventId={eventId}
          askInTopicIds={list.askInTopicIds}
          onAsked={() => {
            notify(t('agenda.amendments.sent'), 'success');
            onAsked();
          }}
          onClose={() => setIsAsking(false)}
        />
      )}
    </>
  );
}
