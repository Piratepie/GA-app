import type { DelegationDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Disclosure } from '@/components/ui/disclosure';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { formatDateTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { formPath, stateOf, useDeleteDelegation, useReviewDelegation } from './api';
import { ProxyAnswer } from './ProxyAnswer';
import { SignButton } from './SignButton';

const STATUS_VARIANT = {
  toSign: 'secondary',
  SUBMITTED: 'secondary',
  RETURNED: 'destructive',
  CONFIRMED: 'success',
} as const;

const personLabel = ({ name, section }: { name: string; section: string }) =>
  [name, section].filter(Boolean).join(', ');

/** One line per country. It opens in place for the delegates, the letter and the buttons. */
export function DelegationRow({
  delegation,
  eventId,
  canManage,
  isOpenAtFirst = false,
}: {
  delegation: DelegationDto;
  eventId: string;
  canManage: boolean;
  isOpenAtFirst?: boolean;
}) {
  const { t } = useTranslation();
  const { organisation, status, voter, problem, document, delegates, reviewNote } = delegation;
  const state = stateOf(delegation);
  const isUnanswered = problem === 'PROXY_NOT_ANSWERED';
  const proxyHolder = delegation.proxyOrganisation?.name ?? delegation.proxyPerson?.name;

  return (
    <Disclosure
      title={organisation.name}
      isOpenAtFirst={isOpenAtFirst}
      fact={
        <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
          <span className="break-words">
            {proxyHolder
              ? t('delegations.proxyBy', { name: proxyHolder })
              : (voter?.name ?? t('delegations.nobody'))}
          </span>
          {problem && (
            <Badge variant={isUnanswered ? 'secondary' : 'destructive'}>
              {t(isUnanswered ? 'delegations.toAccept' : 'delegations.problem')}
            </Badge>
          )}
          {/* The team sees the state in the title of the group. */}
          {!canManage && (
            <Badge variant={STATUS_VARIANT[state]}>{t(`delegations.status.${state}`)}</Badge>
          )}
        </span>
      }
    >
      <div className="space-y-3">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {proxyHolder && (
            <div>
              <dt className="text-muted-foreground">{t('delegations.proxyTo')}</dt>
              <dd className="font-medium break-words">{proxyHolder}</dd>
            </div>
          )}
          <div>
            <dt className="text-muted-foreground">{t('delegations.voter')}</dt>
            <dd className="font-medium break-words">
              {voter ? personLabel(voter) : t('delegations.nobody')}
            </dd>
          </div>
          {delegates.length > 0 && (
            <div>
              <dt className="text-muted-foreground">{t('delegations.delegates')}</dt>
              {delegates.map((person) => (
                <dd key={person.id} className="break-words">
                  {personLabel(person)}
                </dd>
              ))}
            </div>
          )}
          {document && (
            <div>
              <dt className="text-muted-foreground">{t('delegations.letter')}</dt>
              <dd>
                {document.url ? (
                  <a
                    href={document.url}
                    className="inline-flex min-h-6 items-center font-semibold break-all text-esn-cyan-text underline underline-offset-4"
                  >
                    {document.name}
                  </a>
                ) : (
                  <span className="break-all">{document.name}</span>
                )}
              </dd>
            </div>
          )}
          {delegation.signedAt && (
            <div>
              <dt className="text-muted-foreground">{t('delegations.signedBy')}</dt>
              {delegation.signedBy && (
                <dd className="break-words">{personLabel(delegation.signedBy)}</dd>
              )}
              <dd>{formatDateTime(delegation.signedAt)}</dd>
            </div>
          )}
          {delegation.proxyAcceptedAt && (
            <div>
              <dt className="text-muted-foreground">{t('delegations.proxyAcceptedBy')}</dt>
              {delegation.proxyAcceptedBy && (
                <dd className="break-words">{personLabel(delegation.proxyAcceptedBy)}</dd>
              )}
              <dd>{formatDateTime(delegation.proxyAcceptedAt)}</dd>
            </div>
          )}
        </dl>
        {delegation.canAnswerProxy && <ProxyAnswer delegation={delegation} />}
        {delegation.isToSign && (
          <Alert variant="info">
            {t('delegations.signature.toDo', { name: organisation.name })}
          </Alert>
        )}
        {problem && !delegation.canAnswerProxy && (
          <Alert variant={isUnanswered ? 'info' : 'warning'}>
            {t(`delegations.problems.${problem}`)}
          </Alert>
        )}
        {reviewNote && (
          <Alert
            variant={status === 'RETURNED' ? 'warning' : 'info'}
            title={t(status === 'RETURNED' ? 'delegations.toChange' : 'delegations.remark')}
          >
            <p className="break-words whitespace-pre-wrap">{reviewNote}</p>
          </Alert>
        )}
        {delegation.canEdit && (
          <Actions delegation={delegation} eventId={eventId} canManage={canManage} />
        )}
      </div>
    </Disclosure>
  );
}

function Actions({
  delegation,
  eventId,
  canManage,
}: {
  delegation: DelegationDto;
  eventId: string;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const remove = useDeleteDelegation(delegation.id);
  const [isDeleting, setIsDeleting] = useState(false);
  const { id, name } = delegation.organisation;
  const isToReview = canManage && delegation.status === 'SUBMITTED';
  const editPath = formPath(eventId, id);
  return (
    <>
      <ActionBar
        label={name}
        more={[
          isToReview && { label: t('common.edit'), to: editPath },
          canManage && {
            label: t('common.delete'),
            onSelect: () => setIsDeleting(true),
            isDestructive: true,
          },
        ]}
      >
        {isToReview ? (
          <Review delegation={delegation} />
        ) : (
          <>
            {delegation.statement && (
              <SignButton delegation={delegation} statement={delegation.statement} />
            )}
            <Link
              to={editPath}
              aria-label={`${t('common.edit')}: ${name}`}
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('common.edit')}
            </Link>
          </>
        )}
      </ActionBar>
      <ConfirmDialog
        open={isDeleting}
        title={t('delegations.deleteTitle', { name })}
        description={t('delegations.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onConfirm={() => remove.mutateAsync(undefined)}
        onClose={() => setIsDeleting(false)}
      />
    </>
  );
}

function Review({ delegation }: { delegation: DelegationDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const review = useReviewDelegation(delegation.id);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState('');
  const { name } = delegation.organisation;

  const send = (decision: 'CONFIRM' | 'RETURN') =>
    review.mutate(
      { decision, note: decision === 'RETURN' ? note : '', updatedAt: delegation.updatedAt },
      {
        onSuccess: () =>
          notify(
            t(`delegations.review.${decision === 'CONFIRM' ? 'confirmed' : 'returned'}`),
            'success',
          ),
        onError: (err) => decision === 'CONFIRM' && notify(errorMessage(err), 'error'),
      },
    );

  return (
    <>
      {!delegation.isToSign && (
        <Button
          disabled={review.isPending}
          aria-label={`${t('delegations.review.confirm')}: ${name}`}
          onClick={() => send('CONFIRM')}
        >
          {t('delegations.review.confirm')}
        </Button>
      )}
      <Button
        variant="outline"
        aria-label={`${t('delegations.review.return')}: ${name}`}
        onClick={() => setReturning(true)}
      >
        {t('delegations.review.return')}
      </Button>
      <Dialog open={returning} onOpenChange={setReturning}>
        <DialogContent className="max-w-md">
          <DialogTitle>{t('delegations.review.returnTitle', { name })}</DialogTitle>
          <DialogDescription>{t('delegations.review.returnText')}</DialogDescription>
          <div className="mt-4 space-y-4">
            <Field id="delegation-note" label={t('delegations.toChange')}>
              <Textarea
                id="delegation-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={5_000}
              />
            </Field>
            {review.error && <Alert variant="error">{errorMessage(review.error)}</Alert>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReturning(false)}>
                {t('common.cancel')}
              </Button>
              <Button disabled={!note.trim() || review.isPending} onClick={() => send('RETURN')}>
                {t('delegations.review.return')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
