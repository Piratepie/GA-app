import {
  type ProposalDto,
  type ProposalKind,
  ProposalKindSchema,
  type ProposalListDto,
  type ProposerType,
  ProposerTypeSchema,
} from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { titleOf, useProposal, useProposals, useSubmitProposal, useUpdateProposal } from './api';

/** A new proposal, or with `?amends=` a change to one that is published. */
export function NewProposalPage() {
  const [params] = useSearchParams();
  const parentId = params.get('amends');
  const parent = useProposal(parentId);
  const list = useProposals(parent.data?.event.id ?? params.get('event') ?? '');
  const submit = useSubmitProposal();
  const error = parent.error ?? list.error;

  if (error) return <LoadError error={error} />;
  if (!list.data || (parentId && !parent.data)) return <Skeleton className="h-96 w-full" />;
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
  if (proposal.error) return <LoadError error={proposal.error} />;
  if (!proposal.data) return <Skeleton className="h-96 w-full" />;
  if (!proposal.data.canEdit) return <Navigate to={`/proposals/${id}`} replace />;
  return <ProposalForm proposal={proposal.data} onSave={(values) => update.mutateAsync(values)} />;
}

function LoadError({ error }: { error: Error }) {
  const errorMessage = useErrorMessage();
  return <Alert variant="error">{errorMessage(error)}</Alert>;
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
  const navigate = useNavigate();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const { markChanged, markSaved } = useUnsavedGuard();
  const isAmendment = parent !== null || Boolean(proposal?.parentId);
  const [values, setValues] = useState<Values>({
    kind: proposal?.kind ?? parent?.kind ?? 'STATUTES',
    proposer: proposal?.proposer ?? (list?.isBoard ? 'BOARD' : 'ORGANISATION'),
    proposerName: '',
    title: proposal?.title ?? '',
    rationale: proposal?.rationale ?? '',
    currentText: proposal?.currentText ?? parent?.proposedText ?? '',
    proposedText: proposal?.proposedText ?? parent?.proposedText ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const change = (patch: Partial<Values>) => {
    markChanged();
    setValues((prev) => ({ ...prev, ...patch }));
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const saved = await onSave(values);
      markSaved();
      notify(t('proposals.form.sent'), 'success');
      navigate(`/proposals/${saved.id}`, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <form className="mx-auto max-w-3xl space-y-5" onSubmit={(event) => void save(event)}>
      <h1 className="text-2xl font-bold tracking-tight">
        {parent
          ? t('proposals.form.amendTitle', { title: titleOf(parent) })
          : t(proposal ? 'proposals.form.editTitle' : 'proposals.new')}
      </h1>
      {proposal?.status === 'RETURNED' && proposal.reviewNote && (
        <Alert variant="warning" title={t('proposals.toChange')}>
          {proposal.reviewNote}
        </Alert>
      )}
      {!isAmendment && !proposal && (
        <Field id="proposal-kind" label={t('proposals.form.kind')}>
          <Select
            id="proposal-kind"
            value={values.kind}
            onChange={(event) => change({ kind: ProposalKindSchema.parse(event.target.value) })}
          >
            {ProposalKindSchema.options.map((kind) => (
              <option key={kind} value={kind}>
                {t(`proposals.kinds.${kind}`)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {list && <Proposer list={list} values={values} onChange={change} />}
      <Field id="proposal-title" label={t('proposals.form.title')}>
        <Input
          id="proposal-title"
          value={values.title}
          onChange={(event) => change({ title: event.target.value })}
          required
          maxLength={200}
        />
      </Field>
      {!isAmendment && (
        <Field
          id="proposal-current"
          label={t('proposals.currentText')}
          hint={t('proposals.form.currentHint')}
        >
          <Textarea
            id="proposal-current"
            className="min-h-40"
            value={values.currentText}
            onChange={(event) => change({ currentText: event.target.value })}
            maxLength={50_000}
          />
        </Field>
      )}
      <Field
        id="proposal-text"
        label={t(isAmendment ? 'proposals.amendedText' : 'proposals.proposedText')}
        hint={t(isAmendment ? 'proposals.form.amendedHint' : 'proposals.form.proposedHint')}
      >
        <Textarea
          id="proposal-text"
          className="min-h-40"
          value={values.proposedText}
          onChange={(event) => change({ proposedText: event.target.value })}
          maxLength={50_000}
        />
      </Field>
      <Field id="proposal-rationale" label={t('proposals.rationale')}>
        <Textarea
          id="proposal-rationale"
          className="min-h-32"
          value={values.rationale}
          onChange={(event) => change({ rationale: event.target.value })}
          required
          maxLength={50_000}
        />
      </Field>
      {error && <Alert variant="error">{error}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => navigate(-1)}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={saving}>
          {t('proposals.form.send')}
        </Button>
      </div>
    </form>
  );
}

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
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id="proposal-proposer" label={t('proposals.form.proposer')}>
        <Select
          id="proposal-proposer"
          value={values.proposer}
          onChange={(event) => onChange({ proposer: ProposerTypeSchema.parse(event.target.value) })}
        >
          {ProposerTypeSchema.options.map((option) => (
            <option key={option} value={option}>
              {t(`proposals.proposers.${option}`)}
            </option>
          ))}
        </Select>
      </Field>
      {list.canManage && values.proposer === 'ORGANISATION' && (
        <Field id="proposal-organisation" label={t('proposals.form.organisation')}>
          <Input
            id="proposal-organisation"
            value={values.proposerName}
            onChange={(event) => onChange({ proposerName: event.target.value })}
            placeholder={list.organisation}
            maxLength={140}
          />
        </Field>
      )}
    </div>
  );
}
