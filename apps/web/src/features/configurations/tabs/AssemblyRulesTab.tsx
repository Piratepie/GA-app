import {
  type AdminConfiguration,
  type GaRules,
  MAJORITY_RULES,
  type Majority,
} from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormTabs } from '@/components/ui/form-tabs';
import { FractionInput } from '@/components/ui/fraction-input';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useUpdateConfig } from '../queries';
import { SettingGroup, SettingsSave } from '../SettingRows';
import { MajoritiesFields } from './MajoritiesFields';
import { RuleRow } from './RuleRow';

const DAYS = [
  'agendaFinalDays',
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

const NUMBERS = [
  ['maxDelegates', 1, 50],
  ['maxProxies', 0, 100],
] as const satisfies readonly [keyof GaRules, min: number, max: number][];

interface RulesProps {
  rules: GaRules;
  change: (patch: Partial<GaRules>) => void;
}

/** The numbers that the statutes of the organisation decide, for when the assembly changes them. */
export function AssemblyRulesTab({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();
  // Only what somebody changed here, so that saving does not undo what another administrator did.
  const [changes, setChanges] = useState<Partial<GaRules>>({});
  const [majorityChange, setMajorityChange] = useState<{ from: Majority[]; to: Majority[] }>();
  const rules = { ...config.gaRules, ...changes };
  const majorities = majorityChange?.to ?? config.majorities;
  const change = (patch: Partial<GaRules>) => setChanges((prev) => ({ ...prev, ...patch }));

  const save = (event: FormEvent) => {
    event.preventDefault();
    updateConfig.mutate(
      { gaRules: changes, ...(majorityChange && { majorities: majorityChange }) },
      {
        onSuccess: () => {
          setChanges({});
          setMajorityChange(undefined);
          notify(t('configurations.savedSuccess'), 'success');
        },
      },
    );
  };

  return (
    <form onSubmit={save} className="space-y-4 max-sm:[&_[role=tab]]:px-1.5">
      <FormTabs
        sections={[
          {
            id: 'deadlines',
            label: t('configurations.assembly.deadlines'),
            content: <DeadlineRules rules={rules} change={change} />,
          },
          {
            id: 'voting',
            label: t('nav.voting'),
            content: (
              <VotingRules
                rules={rules}
                change={change}
                majorities={majorities}
                onChangeMajorities={(to) =>
                  setMajorityChange((prev) => ({ from: prev?.from ?? config.majorities, to }))
                }
              />
            ),
          },
          {
            id: 'delegates',
            label: t('configurations.assembly.delegatesTab'),
            content: <DelegateRules rules={rules} change={change} />,
          },
          {
            id: 'speaking',
            label: t('configurations.assembly.speakingTab'),
            content: <SpeakingRules rules={rules} change={change} />,
          },
        ]}
      />
      <SettingsSave
        dirty={Object.keys(changes).length > 0 || majorityChange !== undefined}
        saving={updateConfig.isPending}
        error={updateConfig.error}
      />
    </form>
  );
}

function DeadlineRules({ rules, change }: RulesProps) {
  const { t } = useTranslation();
  return (
    <SettingGroup
      title={t('configurations.assembly.deadlines')}
      text={t('configurations.assembly.deadlinesHint')}
    >
      <RuleRow name="agendaProvisionalDays">
        <Input
          id="agendaProvisionalDays"
          type="number"
          min={0}
          max={365}
          value={rules.agendaProvisionalDays ?? ''}
          onChange={({ target }) =>
            change({ agendaProvisionalDays: target.value ? target.valueAsNumber : null })
          }
        />
      </RuleRow>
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
  );
}

function VotingRules({
  rules,
  change,
  majorities,
  onChangeMajorities,
}: RulesProps & {
  majorities: Majority[];
  onChangeMajorities: (majorities: Majority[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <MajoritiesFields
        majorities={majorities}
        usedIds={MAJORITY_RULES.map((key) => rules[key])}
        onChange={onChangeMajorities}
      />
      <SettingGroup title={t('configurations.assembly.majorities')}>
        {MAJORITY_RULES.map((key) => (
          <RuleRow key={key} name={key} isWide>
            <Select
              id={key}
              value={rules[key]}
              onChange={(event) => change({ [key]: event.target.value })}
            >
              {majorities.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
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
    </>
  );
}

function DelegateRules({ rules, change }: RulesProps) {
  const { t } = useTranslation();
  return (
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
  );
}

function SpeakingRules({ rules, change }: RulesProps) {
  const { t } = useTranslation();
  return (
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
  );
}
