import {
  type DecisionDto,
  type DecisionKind,
  DecisionKindSchema,
  ProposalOutcomeSchema,
} from '@ga-app/shared';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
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
import { useDecision, useDecisions, useSaveDecision } from './api';

export function NewDecisionPage() {
  return <DecisionForm />;
}

export function EditDecisionPage() {
  const { id = '' } = useParams();
  const errorMessage = useErrorMessage();
  const { data, error } = useDecision(id);
  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-96 w-full" />;
  // The others are changed where they come from: the vote or the proposal.
  if (data.source !== 'PAST') return <Navigate to={`/decisions/${id}`} replace />;
  return <DecisionForm decision={data} />;
}

const VOTES = ['inFavour', 'against', 'abstentions'] as const;

function DecisionForm({ decision }: { decision?: DecisionDto }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const { markChanged, markSaved } = useUnsavedGuard();
  const save = useSaveDecision(decision?.id);
  // For the names that were used before, so that one assembly keeps one name.
  const { data: register } = useDecisions({});

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const count = (name: string) => (text(name) === '' ? null : Number(text(name)));
    try {
      const saved = await save.mutateAsync({
        decidedOn: text('decidedOn'),
        assembly: text('assembly'),
        title: text('title'),
        kind: DecisionKindSchema.parse(text('kind')),
        outcome: ProposalOutcomeSchema.safeParse(text('outcome')).data ?? null,
        result: text('result'),
        inFavour: count('inFavour'),
        against: count('against'),
        abstentions: count('abstentions'),
        text: text('text'),
        sourceUrl: text('sourceUrl') || null,
      });
      markSaved();
      notify(t('decisions.form.saved'), 'success');
      navigate(`/decisions/${saved.id}`, { replace: true });
    } catch {
      // Shown above the buttons.
    }
  };

  return (
    <form
      className="mx-auto max-w-3xl space-y-5"
      onChange={markChanged}
      onSubmit={(event) => void submit(event)}
    >
      <h1 className="text-2xl font-bold tracking-tight">
        {t(decision ? 'decisions.form.editTitle' : 'decisions.new')}
      </h1>
      {!decision && <Alert variant="info">{t('decisions.form.onlyPast')}</Alert>}
      <Field id="decision-title" label={t('decisions.form.title')}>
        <Input
          id="decision-title"
          name="title"
          defaultValue={decision?.title}
          required
          maxLength={300}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="decision-assembly" label={t('decisions.assembly')}>
          <Input
            id="decision-assembly"
            name="assembly"
            list="decision-assemblies"
            defaultValue={decision?.assembly ?? ''}
            required
            maxLength={200}
          />
          <datalist id="decision-assemblies">
            {register?.assemblies.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>
        <Field id="decision-date" label={t('decisions.form.date')}>
          <Input
            id="decision-date"
            name="decidedOn"
            type="date"
            defaultValue={decision?.decidedOn ?? ''}
            required
          />
        </Field>
        <Field id="decision-kind" label={t('decisions.kind')}>
          <Select
            id="decision-kind"
            name="kind"
            defaultValue={decision?.kind ?? ('OTHER' satisfies DecisionKind)}
          >
            {DecisionKindSchema.options.map((kind) => (
              <option key={kind} value={kind}>
                {t(`decisions.kinds.${kind}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="decision-outcome" label={t('decisions.outcome')}>
          <Select id="decision-outcome" name="outcome" defaultValue={decision?.outcome ?? ''}>
            <option value="">{t('decisions.form.noOutcome')}</option>
            {ProposalOutcomeSchema.options.map((outcome) => (
              <option key={outcome} value={outcome}>
                {t(`proposals.outcomes.${outcome}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field
        id="decision-result"
        label={t('decisions.form.result')}
        hint={t('decisions.form.resultHint')}
      >
        <Input
          id="decision-result"
          name="result"
          defaultValue={decision?.result ?? ''}
          maxLength={500}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        {VOTES.map((key) => (
          <Field key={key} id={`decision-${key}`} label={t(`decisions.votes.${key}`)}>
            <Input
              id={`decision-${key}`}
              name={key}
              type="number"
              inputMode="numeric"
              min={0}
              defaultValue={decision?.pastVotes?.[key] ?? ''}
            />
          </Field>
        ))}
      </div>
      <Field id="decision-text" label={t('decisions.text')}>
        <Textarea
          id="decision-text"
          name="text"
          className="min-h-40"
          defaultValue={decision?.text}
          maxLength={50_000}
        />
      </Field>
      <Field id="decision-source" label={t('decisions.form.source')}>
        <Input
          id="decision-source"
          name="sourceUrl"
          type="url"
          placeholder="https://"
          defaultValue={decision?.sourceUrl ?? ''}
          maxLength={2_000}
        />
      </Field>
      {save.error && <Alert variant="error">{errorMessage(save.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => navigate(-1)}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}
