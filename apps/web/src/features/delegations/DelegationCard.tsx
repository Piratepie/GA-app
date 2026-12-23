import type { DelegationDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { formPath, useDeleteDelegation, useReviewDelegation } from './api';

const STATUS_VARIANT = {
  SUBMITTED: 'secondary',
  RETURNED: 'destructive',
  CONFIRMED: 'success',
} as const;

const personLabel = ({ name, section }: { name: string; section: string }) =>
  [name, section].filter(Boolean).join(', ');

export function DelegationCard({
  delegation,
  eventId,
  canManage,
}: {
  delegation: DelegationDto;
  eventId: string;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const { organisation, status, voter, problem, document, delegates, reviewNote } = delegation;
  const proxyHolder = delegation.proxyOrganisation?.name ?? delegation.proxyPerson?.name;

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 font-semibold break-words">{organisation.name}</h3>
        <Badge variant={STATUS_VARIANT[status]}>{t(`delegations.status.${status}`)}</Badge>
        {proxyHolder && <Badge variant="outline">{t('delegations.proxy')}</Badge>}
      </div>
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
      </dl>
      {problem && <Alert variant="warning">{t(`delegations.problems.${problem}`)}</Alert>}
      {reviewNote && (
        <Alert
          variant={status === 'RETURNED' ? 'warning' : 'info'}
          title={t(status === 'RETURNED' ? 'delegations.toChange' : 'delegations.remark')}
        >
          <p className="break-words whitespace-pre-wrap">{reviewNote}</p>
        </Alert>
      )}
      {delegation.canEdit && (
        <div className="flex flex-wrap gap-2">
          {canManage && status === 'SUBMITTED' && <Review delegation={delegation} />}
          <Link
            to={formPath(eventId, organisation.id)}
            aria-label={`${t('common.edit')}: ${organisation.name}`}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('common.edit')}
          </Link>
          {canManage && <Delete delegation={delegation} />}
        </div>
      )}
    </Card>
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
      <Button
        disabled={review.isPending}
        aria-label={`${t('delegations.review.confirm')}: ${name}`}
        onClick={() => send('CONFIRM')}
      >
        {t('delegations.review.confirm')}
      </Button>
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

function Delete({ delegation }: { delegation: DelegationDto }) {
  const { t } = useTranslation();
  const remove = useDeleteDelegation(delegation.id);
  const [open, setOpen] = useState(false);
  const { name } = delegation.organisation;
  return (
    <>
      <Button
        variant="ghost"
        aria-label={`${t('common.delete')}: ${name}`}
        onClick={() => setOpen(true)}
      >
        {t('common.delete')}
      </Button>
      <ConfirmDialog
        open={open}
        title={t('delegations.deleteTitle', { name })}
        description={t('delegations.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onConfirm={() => remove.mutateAsync(undefined)}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
