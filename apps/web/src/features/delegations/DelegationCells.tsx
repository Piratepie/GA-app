import { DelegationProblem, DelegationStatus } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Note } from '@/components/ui/note';
import { Cell, rowLink } from '@/components/ui/rows';
import { cn } from '@/lib/cn';
import { stateOf } from './domain/delegation';
import { ProxyAnswer } from './ProxyAnswer';
import { type DelegationProps, RegistrationDialog } from './RegistrationDialog';
import { SignButton } from './SignButton';

const STATUS_VARIANT = {
  toSign: 'warning',
  SUBMITTED: 'default',
  RETURNED: 'destructive',
  CONFIRMED: 'success',
} as const;

/** The list answers who casts each vote; registration and review details open separately. */
export function DelegationCells({ delegation, eventId, canManage }: DelegationProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const { organisation, status, voter, problem, reviewNote, statement } = delegation;
  const state = stateOf(delegation);
  const isUnanswered = problem === DelegationProblem.PROXY_NOT_ANSWERED;
  const proxyHolder = delegation.proxyOrganisation?.name ?? delegation.proxyPerson?.name;
  const showsReturnNote =
    !canManage && delegation.canEdit && status === DelegationStatus.RETURNED && reviewNote;

  return (
    <>
      <h3 className="min-w-0 font-sans text-base font-semibold wrap-anywhere max-lg:basis-full">
        <button
          type="button"
          aria-haspopup="dialog"
          className={cn('min-h-6 cursor-pointer text-start', rowLink)}
          onClick={() => setIsOpen(true)}
        >
          {organisation.name}
        </button>
      </h3>
      <Cell>
        {proxyHolder
          ? t('delegations.proxyBy', { name: proxyHolder })
          : (voter?.name ?? t('delegations.nobody'))}
      </Cell>
      <div className="flex flex-wrap gap-1.5">
        <Badge variant={STATUS_VARIANT[state]}>{t(`delegations.status.${state}`)}</Badge>
        {problem && (
          <Badge variant={isUnanswered ? 'warning' : 'destructive'}>
            {t(isUnanswered ? 'delegations.toAccept' : 'delegations.problem')}
          </Badge>
        )}
      </div>
      {/* What somebody has to do here must not wait behind the details. */}
      <div className="relative col-span-full basis-full space-y-3 empty:hidden">
        {showsReturnNote && (
          <p className="text-sm wrap-anywhere whitespace-pre-wrap">{reviewNote}</p>
        )}
        {delegation.canAnswerProxy && <ProxyAnswer delegation={delegation} />}
        {!canManage && statement && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Note>{t('delegations.signature.toDo', { name: organisation.name })}</Note>
            <SignButton delegation={delegation} statement={statement} />
          </div>
        )}
      </div>
      {isOpen && (
        <RegistrationDialog
          delegation={delegation}
          eventId={eventId}
          canManage={canManage}
          onClose={() => setIsOpen(false)}
        />
      )}
    </>
  );
}
