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
import { FractionInput } from '@/components/ui/fraction-input';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUpdateConfig } from '../api';
import { SettingGroup, SettingRow } from '../SettingRows';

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
  // Only what somebody changed here, so that saving does not undo what another administrator did.
  const [changes, setChanges] = useState<Partial<GaRules>>({});
  const [votingChanges, setVotingChanges] = useState<Partial<VotingRules>>({});
  const rules = { ...config.gaRules, ...changes };
  const votingRules = { ...config.votingRules, ...votingChanges };
  const change = (patch: Partial<GaRules>) => setChanges((prev) => ({ ...prev, ...patch }));

  const save = (event: FormEvent) => {
    event.preventDefault();
    updateConfig.mutate(
      { gaRules: changes, votingRules: votingChanges },
      {
        onSuccess: () => {
          setChanges({});
          setVotingChanges({});
          notify(t('configurations.savedSuccess'), 'success');
        },
      },
    );
  };

  return (
    <form onSubmit={save} className="space-y-8">
      <SettingGroup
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
      </SettingGroup>

      <SettingGroup title={t('configurations.assembly.majorities')}>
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
      </SettingGroup>

      <SettingGroup
        title={t('configurations.assembly.counting')}
        text={t('configurations.assembly.countingHint')}
      >
        {COUNTING.map((key) => (
          <RuleRow key={key} name={key}>
            <Switch
              id={key}
              checked={votingRules[key]}
              onCheckedChange={(checked) =>
                setVotingChanges((prev) => ({ ...prev, [key]: checked }))
              }
            />
          </RuleRow>
        ))}
      </SettingGroup>

      <SettingGroup title={t('voting.weights.title')}>
        <RuleRow name="equalVoteShare" isWide>
          <FractionInput
            id="equalVoteShare"
            value={rules.equalVoteShare}
            onChange={(equalVoteShare) => change({ equalVoteShare })}
          />
        </RuleRow>
      </SettingGroup>

      <SettingGroup title={t('delegations.title')}>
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
      </SettingGroup>

      <SettingGroup title={t('configurations.assembly.speakingAndMinutes')}>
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
      </SettingGroup>

      {updateConfig.error && <Alert variant="error">{errorMessage(updateConfig.error)}</Alert>}
      <Button type="submit" disabled={updateConfig.isPending}>
        {t('common.save')}
      </Button>
    </form>
  );
}

function RuleRow({
  name,
  isWide,
  children,
}: {
  name: string;
  isWide?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <SettingRow
      id={name}
      label={t(`configurations.assembly.${name}`)}
      hint={t(`configurations.assembly.sources.${name}`)}
      isWide={isWide ?? false}
    >
      {children}
    </SettingRow>
  );
}
