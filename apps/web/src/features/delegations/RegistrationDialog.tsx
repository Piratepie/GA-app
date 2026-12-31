import { type DelegationDto, DelegationReview, DelegationStatus } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { EditButton } from '@/components/ui/edit-button';
import { LongTextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { useToast } from '@/components/ui/toast';
import { useNotifyError } from '@/lib/useNotifyError';
import { DelegationSteps } from './DelegationSteps';
import { formPath } from './domain/delegation';
import { useDeleteDelegation, useReviewDelegation } from './queries';
import { Representatives } from './RegistrationFacts';
import { SignButton } from './SignButton';

export interface DelegationProps {
  delegation: DelegationDto;
  eventId: string;
  canManage: boolean;
}

export type RegistrationView = 'details' | 'return' | 'delete';

export function RegistrationDialog({
  delegation,
  eventId,
  canManage,
  initialView = 'details',
  onClose,
}: DelegationProps & {
  /** Somebody who wants to send it back or delete it does not have to see it first. */
  initialView?: RegistrationView;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const remove = useDeleteDelegation(delegation.id);
  const [view, setView] = useState<RegistrationView>(initialView);
  const { name } = delegation.organisation;
  const leave = () => (initialView === 'details' ? setView('details') : onClose());

  if (view === 'delete') {
    return (
      <DeleteDialog
        title={t('delegations.deleteTitle', { name })}
        description={t('delegations.deleteText')}
        onDelete={async () => {
          await remove.mutateAsync(undefined);
          onClose();
        }}
        onClose={leave}
      />
    );
  }

  if (view === 'return') {
    return <ReturnForm delegation={delegation} onDone={onClose} onCancel={leave} />;
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent bodyClassName="space-y-3 sm:space-y-4">
        <DialogTitle className="wrap-anywhere">{name}</DialogTitle>
        <DelegationSteps delegation={delegation} />
        <Representatives delegation={delegation} />
        {delegation.canEdit && (
          <RegistrationActions
            delegation={delegation}
            eventId={eventId}
            canManage={canManage}
            onReturn={() => setView('return')}
            onDelete={() => setView('delete')}
            onDone={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The team sends a registration back, and says what has to change. */
function ReturnForm({
  delegation,
  onDone,
  onCancel,
}: {
  delegation: DelegationDto;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const review = useReviewDelegation(delegation.id);
  const [note, setNote] = useState('');
  const send = async () => {
    await review.mutateAsync({
      decision: DelegationReview.RETURN,
      note,
      updatedAt: delegation.updatedAt,
    });
    notify(t('delegations.review.returned'), 'success');
  };
  return (
    <FormDialog
      title={t('delegations.review.returnTitle', { name: delegation.organisation.name })}
      description={t('delegations.review.returnText')}
      submitLabel={t('delegations.review.return')}
      disabled={!note.trim()}
      onSubmit={send}
      onClose={onDone}
      onCancel={onCancel}
    >
      <LongTextField
        id="delegation-note"
        label={t('delegations.toChange')}
        value={note}
        onChange={setNote}
        required
        maxLength={5_000}
      />
    </FormDialog>
  );
}

/** The registration is right as it was read. */
export function useConfirmDelegation(delegation: DelegationDto, onDone?: () => void) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const onError = useNotifyError();
  const review = useReviewDelegation(delegation.id);
  const confirm = () =>
    review.mutate(
      { decision: DelegationReview.CONFIRM, note: '', updatedAt: delegation.updatedAt },
      {
        onSuccess: () => {
          notify(t('delegations.review.confirmed'), 'success');
          onDone?.();
        },
        onError,
      },
    );
  return { confirm, isPending: review.isPending };
}

function RegistrationActions({
  delegation,
  eventId,
  canManage,
  onReturn,
  onDelete,
  onDone,
}: DelegationProps & { onReturn: () => void; onDelete: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const { confirm, isPending } = useConfirmDelegation(delegation, onDone);
  const { id, name } = delegation.organisation;
  const isToReview = canManage && delegation.status === DelegationStatus.SUBMITTED;
  const editPath = formPath(eventId, id);
  return (
    <ActionBar
      label={name}
      more={[
        isToReview && { label: t('common.edit'), to: editPath },
        canManage && {
          label: t('common.delete'),
          onSelect: onDelete,
          isDestructive: true,
        },
      ]}
    >
      {canManage && delegation.statement && (
        <SignButton delegation={delegation} statement={delegation.statement} />
      )}
      {isToReview ? (
        <>
          {!delegation.isToSign && (
            <Button
              disabled={isPending}
              aria-label={`${t('delegations.review.confirm')}: ${name}`}
              onClick={confirm}
            >
              {t('delegations.review.confirm')}
            </Button>
          )}
          <Button
            variant="outline"
            aria-label={`${t('delegations.review.return')}: ${name}`}
            onClick={onReturn}
          >
            {t('delegations.review.return')}
          </Button>
        </>
      ) : (
        <EditButton to={editPath} name={name} />
      )}
    </ActionBar>
  );
}
