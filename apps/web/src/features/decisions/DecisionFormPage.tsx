import {
  type DecisionDto,
  type DecisionKind,
  DecisionKindSchema,
  DecisionSource,
  ProposalOutcomeSchema,
} from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router';
import { FormPage } from '@/components/layout/FormPage';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SuggestInput } from '@/components/ui/suggest-input';
import { Textarea } from '@/components/ui/textarea';
import { useDecision, useDecisions, useSaveDecision } from './queries';

export function NewDecisionPage() {
  return <DecisionForm />;
}

export function EditDecisionPage() {
  const { id = '' } = useParams();
  const { data, error } = useDecision(id);
  if (!data) return <PageNotLoaded error={error} />;
  // The others are changed where they come from: the vote or the proposal.
  if (data.source !== DecisionSource.PAST) return <Navigate to={`/decisions/${id}`} replace />;
  return <DecisionForm decision={data} />;
}

const VOTES = ['inFavour', 'against', 'abstentions'] as const;

function DecisionForm({ decision }: { decision?: DecisionDto }) {
  const { t } = useTranslation();
  const saveDecision = useSaveDecision(decision?.id);

  const save = async (data: FormData) => {
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const count = (name: string) => (text(name) === '' ? null : Number(text(name)));
    const saved = await saveDecision.mutateAsync({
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
    return `/decisions/${saved.id}`;
  };

  return (
    <FormPage
      title={t(decision ? 'decisions.form.editTitle' : 'decisions.new')}
      back={
        decision
          ? { to: `/decisions/${decision.id}`, label: decision.title }
          : { to: '/decisions', label: t('decisions.back') }
      }
      intro={!decision && t('decisions.form.onlyPast')}
      submitLabel={t('common.save')}
      savedMessage={t('decisions.form.saved')}
      onSave={save}
      sections={[
        {
          id: 'decision',
          label: t('decisions.form.decisionTab'),
          content: <DecisionFields decision={decision} />,
        },
        {
          id: 'details',
          label: t('decisions.optionalSupportingDetails'),
          content: <DetailFields decision={decision} />,
        },
      ]}
    />
  );
}

/** The form reads these fields by their name when it is saved. */
interface FieldsProps {
  decision: DecisionDto | undefined;
}

function DecisionFields({ decision }: FieldsProps) {
  const { t } = useTranslation();
  // For the names that were used before, so that one assembly keeps one name.
  const { data: register } = useDecisions({});
  return (
    <>
      <Field id="decision-title" label={t('decisions.form.title')}>
        <Input
          id="decision-title"
          name="title"
          defaultValue={decision?.title}
          required
          maxLength={300}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="col-span-2 sm:col-span-1">
          <Field id="decision-assembly" label={t('decisions.assembly')}>
            <SuggestInput
              id="decision-assembly"
              name="assembly"
              suggestions={(register?.assemblies ?? []).map((name) => ({ value: name }))}
              defaultValue={decision?.assembly ?? ''}
              required
              maxLength={200}
            />
          </Field>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <Field id="decision-date" label={t('decisions.form.date')}>
            <Input
              id="decision-date"
              name="decidedOn"
              type="date"
              defaultValue={decision?.decidedOn ?? ''}
              required
            />
          </Field>
        </div>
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
    </>
  );
}

function DetailFields({ decision }: FieldsProps) {
  const { t } = useTranslation();
  return (
    <>
      <Field id="decision-text" label={t('decisions.text')}>
        <Textarea
          id="decision-text"
          name="text"
          className="min-h-28"
          defaultValue={decision?.text}
          maxLength={50_000}
        />
      </Field>
      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold">{t('decisions.vote')}</legend>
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
      </fieldset>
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
    </>
  );
}
