import { type DelegationDto, DelegationProblem } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ProxyBadge } from '@/components/ProxyBadge';
import { Steps } from '@/components/ui/steps';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/dates';
import { type DelegationStep, holderOf, stepsOf } from './domain/delegation';
import { personLabel } from './RegistrationFacts';

/** How far a registration is: who votes, whether they accepted, the signature and the check. */
export function DelegationSteps({ delegation }: { delegation: DelegationDto }) {
  const { t } = useTranslation();
  const steps = stepsOf(delegation);
  return (
    <Steps
      steps={steps.map((step) => ({
        id: step.id,
        title: t(`delegations.steps.${step.id}`),
        detail: <StepText step={step} delegation={delegation} />,
        isDone: step.state === 'done',
        isWrong: step.state === 'wrong',
      }))}
      currentId={steps.find(({ state }) => state === 'next')?.id ?? null}
    />
  );
}

function StepText({ step, delegation }: { step: DelegationStep; delegation: DelegationDto }) {
  const { t } = useTranslation();
  const { voter, problem, organisation, reviewNote } = delegation;
  const holder = holderOf(delegation);
  if (step.id === 'voter') {
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          {(voter || !holder) && (
            <span className="text-base text-foreground">
              {voter ? personLabel(voter) : t('delegations.nobody')}
            </span>
          )}
          {holder && <ProxyBadge holder={holder} />}
        </div>
        {step.state === 'wrong' && (
          <p className="text-danger">{t(`delegations.problems.${problem}`)}</p>
        )}
      </>
    );
  }
  if (step.id === 'accept') {
    if (step.state === 'done') {
      return (
        <Proof
          label={t('delegations.proxyAcceptedBy')}
          person={delegation.proxyAcceptedBy}
          time={delegation.proxyAcceptedAt}
        />
      );
    }
    return (
      <p className={cn(problem === DelegationProblem.PROXY_DECLINED && 'text-danger')}>
        {t(`delegations.problems.${problem}`)}
      </p>
    );
  }
  if (step.id === 'sign') {
    if (step.state !== 'done') {
      return <p>{t('delegations.signature.toDo', { name: organisation.name })}</p>;
    }
    return (
      <>
        <Letter document={delegation.document} />
        <Proof
          label={t('delegations.signedBy')}
          person={delegation.signedBy}
          time={delegation.signedAt}
        />
      </>
    );
  }
  if (!reviewNote) return step.state === 'next' && <p>{t('delegations.steps.checkNext')}</p>;
  return (
    <p className="border-s-2 border-border ps-3 whitespace-pre-wrap text-foreground">
      {reviewNote}
    </p>
  );
}

function Letter({ document }: { document: DelegationDto['document'] }): ReactNode {
  if (!document) return null;
  if (!document.url) return <p className="break-all">{document.name}</p>;
  return (
    <a
      href={document.url}
      className="inline-flex min-h-6 items-center font-semibold break-all text-esn-cyan-text underline underline-offset-4"
    >
      {document.name}
    </a>
  );
}

/** Who signed or accepted something in the app, and when. */
function Proof({
  label,
  person,
  time,
}: {
  label: string;
  person: { name: string; section: string } | null;
  time: string | null;
}) {
  if (!time) return null;
  return (
    <p>
      {label} {person && `${personLabel(person)}, `}
      {formatDateTime(time)}
    </p>
  );
}
