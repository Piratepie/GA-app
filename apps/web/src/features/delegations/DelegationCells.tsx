import { DelegationProblem, DelegationStatus } from '@ga-app/shared';
import { Check, FileCheck, Pencil, Signature, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ProxyBadge } from '@/components/ProxyBadge';
import { ActionBar } from '@/components/ui/action-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Cell, Nothing, RowActions, rowLink } from '@/components/ui/rows';
import { cn } from '@/lib/cn';
import { formPath, holderOf, stateOf } from './domain/delegation';
import { ProxyAnswer } from './ProxyAnswer';
import {
  type DelegationProps,
  RegistrationDialog,
  type RegistrationView,
  useConfirmDelegation,
} from './RegistrationDialog';

const STATUS_VARIANT = {
  toSign: 'warning',
  SUBMITTED: 'default',
  RETURNED: 'destructive',
  CONFIRMED: 'success',
} as const;

export function DelegationBadges({ delegation }: Pick<DelegationProps, 'delegation'>) {
  const { t } = useTranslation();
  const state = stateOf(delegation);
  const isUnanswered = delegation.problem === DelegationProblem.PROXY_NOT_ANSWERED;
  return (
    <div className="flex flex-wrap gap-1.5">
      <Badge variant={STATUS_VARIANT[state]}>{t(`delegations.status.${state}`)}</Badge>
      {delegation.problem && (
        <Badge variant={isUnanswered ? 'warning' : 'destructive'}>
          {t(isUnanswered ? 'delegations.toAccept' : 'delegations.problem')}
        </Badge>
      )}
    </div>
  );
}

/** One organisation: who casts its vote, the proof, how far it is, and what the team can do. */
export function DelegationCells({
  delegation,
  eventId,
  canManage,
  holds = [],
}: DelegationProps & {
  /** The organisations whose vote it casts as well. */
  holds?: readonly string[];
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<RegistrationView | null>(null);
  const { organisation, voter } = delegation;
  const holder = holderOf(delegation);

  return (
    <>
      <div className="min-w-0 max-lg:basis-full">
        <h3 className="font-sans text-base font-semibold wrap-anywhere">
          <button
            type="button"
            aria-haspopup="dialog"
            className={cn('min-h-6 cursor-pointer text-start', rowLink)}
            onClick={() => setView('details')}
          >
            {organisation.name}
          </button>
        </h3>
        {holds.length > 0 && (
          <p className="text-sm wrap-anywhere text-muted-foreground">
            {t('delegations.holds', { names: holds.join(', ') })}
          </p>
        )}
      </div>
      <Cell>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {(voter || !holder) && (
            <span className={cn(voter && 'text-foreground')}>
              {voter?.name ?? t('delegations.nobody')}
            </span>
          )}
          {holder && <ProxyBadge holder={holder} />}
        </div>
      </Cell>
      <Cell>
        <Proof delegation={delegation} />
      </Cell>
      <DelegationBadges delegation={delegation} />
      <RowActions>
        {canManage && (
          <TeamActions delegation={delegation} eventId={eventId} onOpen={(next) => setView(next)} />
        )}
      </RowActions>
      {/* What somebody has to do here must not wait behind the details. */}
      {delegation.canAnswerProxy && (
        <div className="relative col-span-full basis-full">
          <ProxyAnswer delegation={delegation} />
        </div>
      )}
      {view && (
        <RegistrationDialog
          delegation={delegation}
          eventId={eventId}
          canManage={canManage}
          initialView={view}
          onClose={() => setView(null)}
        />
      )}
    </>
  );
}

/** The letter opens from the list, because the team reads it before they confirm. */
function Proof({ delegation }: Pick<DelegationProps, 'delegation'>) {
  const { t } = useTranslation();
  const { document, signedAt, organisation } = delegation;
  if (!document && !signedAt) return <Nothing />;
  const Icon = signedAt ? Signature : FileCheck;
  const label = t(signedAt ? 'delegations.signedInApp' : 'delegations.letter');
  const className = 'inline-flex min-h-6 items-center gap-1.5';
  if (!document?.url) {
    return (
      <span className={className}>
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }
  return (
    <a
      href={document.url}
      className={cn(className, 'relative font-semibold text-esn-cyan-text hover:underline')}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {label}
      <span className="sr-only">: {organisation.name}</span>
    </a>
  );
}

function TeamActions({
  delegation,
  eventId,
  onOpen,
}: Pick<DelegationProps, 'delegation' | 'eventId'> & { onOpen: (view: RegistrationView) => void }) {
  const { t } = useTranslation();
  const { confirm, isPending } = useConfirmDelegation(delegation);
  const { id, name } = delegation.organisation;
  const isToReview = delegation.status === DelegationStatus.SUBMITTED;
  return (
    <ActionBar
      isInRow
      label={name}
      more={[
        { label: t('common.edit'), icon: Pencil, to: formPath(eventId, id), editor: true },
        isToReview && {
          label: t('delegations.review.return'),
          icon: Undo2,
          onSelect: () => onOpen('return'),
        },
        {
          label: t('common.delete'),
          icon: Trash2,
          onSelect: () => onOpen('delete'),
          isDestructive: true,
        },
      ]}
    >
      {isToReview && !delegation.isToSign && (
        <Button
          disabled={isPending}
          aria-label={`${t('delegations.review.confirm')}: ${name}`}
          onClick={confirm}
        >
          {t('delegations.review.confirm')}
          <Check className="size-4" aria-hidden="true" />
        </Button>
      )}
    </ActionBar>
  );
}
