import { type AgendaAmendmentDto, type AgendaDto, formatUserOrigin } from '@ga-app/shared';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EntryList, EntryRow } from '@/components/ui/entry-list';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useLinkedElement } from '@/lib/useLinkedElement';
import { useAmendments, useChangeAmendments } from './api';

const BADGE = { SUBMITTED: 'secondary', ACCEPTED: 'success', DECLINED: 'secondary' } as const;

/** What representatives want to change about the provisional agenda, and what the team answered. */
export function Amendments({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const titleId = useId();
  const { data } = useAmendments(eventId);
  useLinkedElement('amendment', data !== undefined);
  const [proposing, setProposing] = useState(false);
  if (!data) return null;
  // Somebody who is writing keeps the text, also when the final agenda comes out meanwhile.
  if (!data.canPropose && data.amendments.length === 0 && !proposing) return null;
  return (
    <section aria-labelledby={titleId} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={titleId} className="text-lg font-bold">
          {t('agenda.amendments.title')}
        </h2>
        {data.canPropose && (
          <Button variant="outline" onClick={() => setProposing(true)}>
            {t('agenda.amendments.propose')}
          </Button>
        )}
      </div>
      {data.amendments.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('agenda.amendments.empty')}</p>
      )}
      <EntryList>
        {data.amendments.map((amendment) => (
          <li key={amendment.id} id={`amendment-${amendment.id}`} tabIndex={-1}>
            <Amendment amendment={amendment} eventId={eventId} canManage={agenda.canManage} />
          </li>
        ))}
      </EntryList>
      {proposing && (
        <ProposeDialog agenda={agenda} eventId={eventId} onClose={() => setProposing(false)} />
      )}
    </section>
  );
}

function Amendment({
  amendment,
  eventId,
  canManage,
}: {
  amendment: AgendaAmendmentDto;
  eventId: string;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const change = useChangeAmendments(eventId);
  const [answering, setAnswering] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const { id, itemTitle, text, status, answer, user, isOwn, createdAt } = amendment;
  const origin = formatUserOrigin(user, config.usersOriginDisplay);
  const isWaiting = status === 'SUBMITTED';

  return (
    <EntryRow
      title={itemTitle ?? t('agenda.amendments.wholeAgenda')}
      headingLevel={3}
      badges={<Badge variant={BADGE[status]}>{t(`agenda.amendments.status.${status}`)}</Badge>}
      facts={[
        t('agenda.amendments.by', { name: [user.name, origin].filter(Boolean).join(', ') }),
        formatDate(createdAt, config.timezone),
      ]}
    >
      <p className="break-words whitespace-pre-wrap">{text}</p>
      {answer && <CurrentAnswer answer={answer} />}
      {(canManage || (isOwn && isWaiting)) && (
        <div className="flex flex-wrap gap-2 pt-1">
          {canManage && (
            <Button
              variant={isWaiting ? 'outline' : 'ghost'}
              aria-label={t(`agenda.amendments.${isWaiting ? 'respondTo' : 'changeAnswerTo'}`, {
                name: user.name,
              })}
              onClick={() => setAnswering(true)}
            >
              {t(`agenda.amendments.${isWaiting ? 'respond' : 'changeAnswer'}`)}
            </Button>
          )}
          {isOwn && isWaiting && (
            <Button variant="ghost" onClick={() => setWithdrawing(true)}>
              {t('agenda.amendments.withdraw')}
            </Button>
          )}
        </div>
      )}
      {answering && (
        <AnswerDialog amendment={amendment} eventId={eventId} onClose={() => setAnswering(false)} />
      )}
      <ConfirmDialog
        open={withdrawing}
        title={t('agenda.amendments.withdraw')}
        description={t('agenda.amendments.withdrawText')}
        confirmLabel={t('agenda.amendments.withdraw')}
        destructive
        onConfirm={() => change.mutateAsync({ action: 'withdraw', id })}
        onClose={() => setWithdrawing(false)}
      />
    </EntryRow>
  );
}

function CurrentAnswer({ answer }: { answer: string }) {
  const { t } = useTranslation();
  return (
    <p className="rounded-lg bg-surface p-3 break-words whitespace-pre-wrap">
      {t('agenda.amendments.answer', { answer })}
    </p>
  );
}

function ProposeDialog({
  agenda,
  eventId,
  onClose,
}: {
  agenda: AgendaDto;
  eventId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const change = useChangeAmendments(eventId);
  const [itemId, setItemId] = useState('');
  const [text, setText] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    change.mutate(
      { action: 'propose', input: { itemId: itemId || null, text } },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('agenda.amendments.propose')}</DialogTitle>
        <DialogDescription>{t('agenda.amendments.intro')}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <Field id="amendment-item" label={t('agenda.amendments.about')}>
            <Select
              id="amendment-item"
              value={itemId}
              onChange={(event) => setItemId(event.target.value)}
            >
              <option value="">{t('agenda.amendments.wholeAgenda')}</option>
              {agenda.items.map((item, index) => (
                <option key={item.id} value={item.id}>
                  {`${index + 1}. ${item.title}`}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="amendment-text" label={t('agenda.amendments.text')}>
            <Textarea
              id="amendment-text"
              className="min-h-28"
              value={text}
              onChange={(event) => setText(event.target.value)}
              required
              maxLength={2000}
            />
          </Field>
          {change.error && <Alert variant="error">{errorMessage(change.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={change.isPending || !text.trim()}>
              {t('agenda.amendments.send')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AnswerDialog({
  amendment,
  eventId,
  onClose,
}: {
  amendment: AgendaAmendmentDto;
  eventId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const change = useChangeAmendments(eventId);
  const [answer, setAnswer] = useState('');
  // Kept from when the dialog opened: a refresh must not hide the answer of somebody else.
  const [previousAnsweredAt] = useState(amendment.answeredAt);
  const send = (status: 'ACCEPTED' | 'DECLINED') =>
    change.mutate(
      { action: 'answer', id: amendment.id, input: { status, answer, previousAnsweredAt } },
      { onSuccess: onClose },
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('agenda.amendments.respondTo', { name: amendment.user.name })}</DialogTitle>
        <DialogDescription>{t('agenda.amendments.respondIntro')}</DialogDescription>
        <div className="mt-4 space-y-4">
          <p className="break-words whitespace-pre-wrap">{amendment.text}</p>
          {amendment.answer && <CurrentAnswer answer={amendment.answer} />}
          <Field
            id="amendment-answer"
            label={t('agenda.amendments.answerLabel')}
            hint={t('agenda.amendments.answerHint')}
          >
            <Textarea
              id="amendment-answer"
              className="min-h-20"
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              maxLength={1000}
            />
          </Field>
          {change.error && <Alert variant="error">{errorMessage(change.error)}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="outline"
              disabled={change.isPending || !answer.trim()}
              onClick={() => send('DECLINED')}
            >
              {t('agenda.amendments.decline')}
            </Button>
            <Button disabled={change.isPending} onClick={() => send('ACCEPTED')}>
              {t('agenda.amendments.accept')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
