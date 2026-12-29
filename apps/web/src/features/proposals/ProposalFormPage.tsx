import {
  type ProposalDto,
  type ProposalKind,
  ProposalKindSchema,
  type ProposalListDto,
  ProposalStatus,
  ProposerType,
  ProposerTypeSchema,
} from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams, useSearchParams } from 'react-router';
import { FormPage } from '@/components/layout/FormPage';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { Alert } from '@/components/ui/alert';
import { LongTextField, SelectField, TextField, toOptions } from '@/components/ui/fields';
import { cn } from '@/lib/cn';
import { useDraft } from '@/lib/useDraft';
import { titleOf } from './domain/proposal';
import { useProposal, useProposals, useSubmitProposal, useUpdateProposal } from './queries';

/** A new proposal, or with `?amends=` a change to one that is published. */
export function NewProposalPage() {
  const [params] = useSearchParams();
  const parentId = params.get('amends');
  const parent = useProposal(parentId);
  const list = useProposals(parent.data?.event.id ?? params.get('event') ?? '');
  const submit = useSubmitProposal();
  const error = parent.error ?? list.error;

  if (!list.data || (parentId && !parent.data)) return <PageNotLoaded error={error} />;
  const { event } = list.data;
  if (!event) return <Navigate to="/proposals" replace />;
  return (
    <ProposalForm
      parent={parent.data ?? null}
      list={list.data}
      onSave={({ proposerName, ...values }) =>
        submit.mutateAsync({
          ...values,
          eventId: event.id,
          parentId,
          ...(proposerName ? { proposerName } : {}),
        })
      }
    />
  );
}

export function EditProposalPage() {
  const { id = '' } = useParams();
  const proposal = useProposal(id);
  const update = useUpdateProposal(id);
  if (!proposal.data) return <PageNotLoaded error={proposal.error} />;
  if (!proposal.data.canEdit) return <Navigate to={`/proposals/${id}`} replace />;
  return <ProposalForm proposal={proposal.data} onSave={(values) => update.mutateAsync(values)} />;
}

interface Values {
  kind: ProposalKind;
  proposer: ProposerType;
  proposerName: string;
  title: string;
  rationale: string;
  currentText: string;
  proposedText: string;
}

function ProposalForm({
  proposal,
  parent = null,
  list,
  onSave,
}: {
  proposal?: ProposalDto;
  parent?: ProposalDto | null;
  /** Only for a new one: who submits it cannot change later. */
  list?: ProposalListDto;
  onSave: (values: Values) => Promise<ProposalDto>;
}) {
  const { t } = useTranslation();
  const isAmendment = parent !== null || Boolean(proposal?.parentId);
  const [values, change] = useDraft<Values>({
    kind: proposal?.kind ?? parent?.kind ?? 'STATUTES',
    proposer: proposal?.proposer ?? (list?.isBoard ? 'BOARD' : 'ORGANISATION'),
    proposerName: '',
    title: proposal?.title ?? '',
    rationale: proposal?.rationale ?? '',
    currentText: proposal?.currentText ?? parent?.proposedText ?? '',
    proposedText: proposal?.proposedText ?? parent?.proposedText ?? '',
  });

  const event = proposal?.event ?? list?.event;
  const back = {
    to: event ? `/proposals?event=${event.id}` : '/proposals',
    label: event ? t('proposals.back', { event: event.name }) : t('proposals.title'),
  };
  return (
    <FormPage
      title={
        parent
          ? t('proposals.form.amendTitle', { title: titleOf(parent) })
          : t(proposal ? 'proposals.form.editTitle' : 'proposals.new')
      }
      back={proposal ? { to: `/proposals/${proposal.id}`, label: proposal.title } : back}
      notice={
        proposal?.status === ProposalStatus.RETURNED &&
        proposal.reviewNote && (
          <Alert variant="warning" title={t('proposals.toChange')}>
            {proposal.reviewNote}
          </Alert>
        )
      }
      submitLabel={t('proposals.form.send')}
      savedMessage={t('proposals.form.sent')}
      onSave={async () => `/proposals/${(await onSave(values)).id}`}
      sections={[
        {
          id: 'proposal',
          label: t('proposals.form.proposalTab'),
          content: (
            <ProposalFields
              proposal={proposal}
              isAmendment={isAmendment}
              list={list}
              values={values}
              change={change}
            />
          ),
        },
        {
          id: 'reasons',
          label: t('proposals.form.reasonsTab'),
          content: (
            <LongTextField
              id="proposal-rationale"
              label={t('proposals.rationale')}
              className="min-h-48 sm:min-h-72"
              value={values.rationale}
              onChange={(value) => change({ rationale: value })}
              required
              maxLength={50_000}
            />
          ),
        },
      ]}
    />
  );
}

/** As much as the screen has left, because these are the texts that people compare. */
const TEXT_HEIGHT = 'min-h-20 sm:min-h-[max(9rem,calc(100dvh-34rem))]';

function Proposer({
  list,
  values,
  onChange,
}: {
  list: ProposalListDto;
  values: Values;
  onChange: (patch: Partial<Values>) => void;
}) {
  const { t } = useTranslation();
  if (!list.isBoard && !list.canManage) {
    return (
      <p className="text-sm">{t('proposals.form.submittingFor', { name: list.organisation })}</p>
    );
  }
  return (
    <div className="grid grid-cols-2 items-end gap-3 sm:gap-4">
      <SelectField
        id="proposal-proposer"
        label={t('proposals.form.proposer')}
        value={values.proposer}
        options={toOptions(ProposerTypeSchema.options, (type) => t(`proposals.proposers.${type}`))}
        onChange={(proposer) => onChange({ proposer })}
      />
      {list.canManage && values.proposer === ProposerType.ORGANISATION && (
        <TextField
          id="proposal-organisation"
          label={t('proposals.form.organisation')}
          value={values.proposerName}
          onChange={(value) => onChange({ proposerName: value })}
          placeholder={list.organisation}
          maxLength={140}
        />
      )}
    </div>
  );
}

function ProposalFields({
  proposal,
  isAmendment,
  list,
  values,
  change,
}: {
  proposal: ProposalDto | undefined;
  isAmendment: boolean;
  list: ProposalListDto | undefined;
  values: Values;
  change: (patch: Partial<Values>) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] sm:gap-4">
        <div className={cn((isAmendment || proposal) && 'sm:col-span-2')}>
          <TextField
            id="proposal-title"
            label={t('proposals.form.title')}
            value={values.title}
            onChange={(value) => change({ title: value })}
            required
            maxLength={200}
          />
        </div>
        {!isAmendment && !proposal && (
          <SelectField
            id="proposal-kind"
            label={t('proposals.form.kind')}
            value={values.kind}
            options={toOptions(ProposalKindSchema.options, (kind) => t(`proposals.kinds.${kind}`))}
            onChange={(kind) => change({ kind })}
          />
        )}
      </div>
      {list && <Proposer list={list} values={values} onChange={change} />}
      <div className={cn('grid items-start gap-3 sm:gap-4', !isAmendment && 'md:grid-cols-2')}>
        {!isAmendment && (
          <LongTextField
            id="proposal-current"
            label={t('proposals.currentText')}
            hint={t('proposals.form.currentHint')}
            className={TEXT_HEIGHT}
            value={values.currentText}
            onChange={(value) => change({ currentText: value })}
            maxLength={50_000}
          />
        )}
        <LongTextField
          id="proposal-text"
          label={t(isAmendment ? 'proposals.amendedText' : 'proposals.proposedText')}
          hint={t(isAmendment ? 'proposals.form.amendedHint' : 'proposals.form.proposedHint')}
          className={TEXT_HEIGHT}
          value={values.proposedText}
          onChange={(value) => change({ proposedText: value })}
          maxLength={50_000}
        />
      </div>
    </>
  );
}
