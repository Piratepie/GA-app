import {
  type AdminConfiguration,
  type GaRules,
  MajorityTypeSchema,
  type VotingRules,
} from '@ga-app/shared';
import { type FormEvent, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { toUpdateConfigurationPayload, useUpdateConfig } from '../api';

const DAYS = [
  'boardSubmitDays',
  'boardPublishDays',
  'submitDays',
  'publishDays',
  'amendmentSubmitDays',
  'amendmentPublishDays',
  'delegationSubmitDays',
  'weightReferenceDays',
  'weightReferenceOnlineDays',
  'weightPublishDays',
] as const satisfies readonly (keyof GaRules)[];

const MAJORITIES = [
  'statutesMajority',
  'internalRulesMajority',
  'otherMajority',
  'amendmentMajority',
  'proceduralMajority',
  'exclusionMajority',
] as const satisfies readonly (keyof GaRules)[];

const NUMBERS = [
  ['maxDelegates', 1, 50],
  ['maxProxies', 0, 100],
] as const satisfies readonly [keyof GaRules, min: number, max: number][];

const COUNTING = [
  'excludeAbstentions',
  'simpleStrict',
  'twoThirdsInclusive',
] as const satisfies readonly (keyof VotingRules)[];

/** The numbers from the Statutes, for when the assembly changes them. */
export function AssemblyRulesTab({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const updateConfig = useUpdateConfig();
  const [rules, setRules] = useState<GaRules>(config.gaRules);
  const [votingRules, setVotingRules] = useState<VotingRules>(config.votingRules);
  const change = (patch: Partial<GaRules>) => setRules((prev) => ({ ...prev, ...patch }));

  const save = (event: FormEvent) => {
    event.preventDefault();
    updateConfig.mutate(toUpdateConfigurationPayload(config, { gaRules: rules, votingRules }), {
      onSuccess: () => notify(t('configurations.savedSuccess'), 'success'),
    });
  };

  return (
    <form onSubmit={save} className="space-y-8">
      <RuleGroup
        title={t('configurations.assembly.deadlines')}
        text={t('configurations.assembly.deadlinesHint')}
      >
        {DAYS.map((key) => (
          <RuleRow key={key} name={key}>
            <Input
              id={key}
              type="number"
              min={0}
              max={365}
              required
              value={rules[key]}
              onChange={(event) => change({ [key]: event.target.valueAsNumber || 0 })}
            />
          </RuleRow>
        ))}
      </RuleGroup>

      <RuleGroup title={t('configurations.assembly.majorities')}>
        {MAJORITIES.map((key) => (
          <RuleRow key={key} name={key} isWide>
            <Select
              id={key}
              value={rules[key]}
              onChange={(event) => change({ [key]: MajorityTypeSchema.parse(event.target.value) })}
            >
              {MajorityTypeSchema.options.map((type) => (
                <option key={type} value={type}>
                  {t(`voting.majority.${type}`)}
                </option>
              ))}
            </Select>
          </RuleRow>
        ))}
      </RuleGroup>

      <RuleGroup
        title={t('configurations.assembly.counting')}
        text={t('configurations.assembly.countingHint')}
      >
        {COUNTING.map((key) => (
          <RuleRow key={key} name={key}>
            <Switch
              id={key}
              checked={votingRules[key]}
              onCheckedChange={(checked) =>
                setVotingRules((prev) => ({ ...prev, [key]: checked }))
              }
            />
          </RuleRow>
        ))}
      </RuleGroup>

      <RuleGroup title={t('delegations.title')}>
        {NUMBERS.map(([key, min, max]) => (
          <RuleRow key={key} name={key}>
            <Input
              id={key}
              type="number"
              min={min}
              max={max}
              required
              value={rules[key]}
              onChange={(event) => change({ [key]: event.target.valueAsNumber || 0 })}
            />
          </RuleRow>
        ))}
        <RuleRow name="delegationDocumentRequired">
          <Switch
            id="delegationDocumentRequired"
            checked={rules.delegationDocumentRequired}
            onCheckedChange={(checked) => change({ delegationDocumentRequired: checked })}
          />
        </RuleRow>
      </RuleGroup>

      <RuleGroup title={t('configurations.assembly.speakingAndMinutes')}>
        <RuleRow name="speakingSeconds">
          <Input
            id="speakingSeconds"
            type="number"
            min={10}
            max={3600}
            value={rules.speakingSeconds ?? ''}
            onChange={(event) => change({ speakingSeconds: event.target.valueAsNumber || null })}
          />
        </RuleRow>
        <RuleRow name="minutesDays">
          <Input
            id="minutesDays"
            type="number"
            min={0}
            max={365}
            required
            value={rules.minutesDays}
            onChange={(event) => change({ minutesDays: event.target.valueAsNumber || 0 })}
          />
        </RuleRow>
      </RuleGroup>

      {updateConfig.error && <Alert variant="error">{errorMessage(updateConfig.error)}</Alert>}
      <Button type="submit" disabled={updateConfig.isPending}>
        {t('common.save')}
      </Button>
    </form>
  );
}

function RuleGroup({
  title,
  text,
  children,
}: {
  title: string;
  text?: string;
  children: ReactNode;
}) {
  return (
    <fieldset>
      <legend className="text-lg font-semibold">{title}</legend>
      {text && <p className="text-sm text-muted-foreground">{text}</p>}
      <Card className="mt-3 divide-y divide-border">{children}</Card>
    </fieldset>
  );
}

/** What the rule is and where it comes from, with its value on the right. */
function RuleRow({
  name,
  isWide = false,
  children,
}: {
  name: string;
  isWide?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={
        isWide
          ? 'flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4'
          : 'flex items-center justify-between gap-4 px-4 py-3'
      }
    >
      <div className="min-w-0 space-y-0.5">
        <Label htmlFor={name}>{t(`configurations.assembly.${name}`)}</Label>
        <p className="text-sm text-muted-foreground">
          {t(`configurations.assembly.sources.${name}`)}
        </p>
      </div>
      <div className={isWide ? 'shrink-0 sm:w-56' : 'flex w-20 shrink-0 justify-end'}>
        {children}
      </div>
    </div>
  );
}
