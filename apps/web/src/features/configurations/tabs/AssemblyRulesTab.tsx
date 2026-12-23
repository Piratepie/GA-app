import { type AdminConfiguration, type GaRules, MajorityTypeSchema } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Field } from '@/components/ui/field';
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

/** The numbers from the Statutes, for when the assembly changes them. */
export function AssemblyRulesTab({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const updateConfig = useUpdateConfig();
  const [rules, setRules] = useState<GaRules>(config.gaRules);
  const change = (patch: Partial<GaRules>) => setRules((prev) => ({ ...prev, ...patch }));

  const save = (event: FormEvent) => {
    event.preventDefault();
    updateConfig.mutate(toUpdateConfigurationPayload(config, { gaRules: rules }), {
      onSuccess: () => notify(t('configurations.savedSuccess'), 'success'),
    });
  };

  return (
    <Card>
      <form onSubmit={save}>
        <CardHeader>
          <CardTitle>{t('configurations.assembly.title')}</CardTitle>
          <CardDescription>{t('configurations.assembly.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <fieldset className="space-y-4">
            <legend className="font-semibold">{t('configurations.assembly.deadlines')}</legend>
            <p className="text-sm text-muted-foreground">
              {t('configurations.assembly.deadlinesHint')}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {DAYS.map((key) => (
                <Field
                  key={key}
                  id={key}
                  label={t(`configurations.assembly.${key}`)}
                  hint={t(`configurations.assembly.sources.${key}`)}
                >
                  <Input
                    id={key}
                    type="number"
                    min={0}
                    max={365}
                    required
                    value={rules[key]}
                    onChange={(event) => change({ [key]: event.target.valueAsNumber || 0 })}
                  />
                </Field>
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-4">
            <legend className="font-semibold">{t('configurations.assembly.majorities')}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {MAJORITIES.map((key) => (
                <Field
                  key={key}
                  id={key}
                  label={t(`configurations.assembly.${key}`)}
                  hint={t(`configurations.assembly.sources.${key}`)}
                >
                  <Select
                    id={key}
                    value={rules[key]}
                    onChange={(event) =>
                      change({ [key]: MajorityTypeSchema.parse(event.target.value) })
                    }
                  >
                    {MajorityTypeSchema.options.map((type) => (
                      <option key={type} value={type}>
                        {t(`voting.majority.${type}`)}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-4">
            <legend className="font-semibold">{t('delegations.title')}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {NUMBERS.map(([key, min, max]) => (
                <Field
                  key={key}
                  id={key}
                  label={t(`configurations.assembly.${key}`)}
                  hint={t(`configurations.assembly.sources.${key}`)}
                >
                  <Input
                    id={key}
                    type="number"
                    min={min}
                    max={max}
                    required
                    value={rules[key]}
                    onChange={(event) => change({ [key]: event.target.valueAsNumber || 0 })}
                  />
                </Field>
              ))}
            </div>
            <div className="space-y-1">
              <div className="flex min-h-11 items-center gap-3">
                <Switch
                  id="delegationDocumentRequired"
                  checked={rules.delegationDocumentRequired}
                  onCheckedChange={(checked) => change({ delegationDocumentRequired: checked })}
                />
                <Label htmlFor="delegationDocumentRequired">
                  {t('configurations.assembly.delegationDocumentRequired')}
                </Label>
              </div>
              <p className="text-xs text-muted-foreground">
                {t('configurations.assembly.sources.delegationDocumentRequired')}
              </p>
            </div>
          </fieldset>
          <fieldset className="space-y-4">
            <legend className="font-semibold">{t('nav.agenda')}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="speakingSeconds"
                label={t('configurations.assembly.speakingSeconds')}
                hint={t('configurations.assembly.sources.speakingSeconds')}
              >
                <Input
                  id="speakingSeconds"
                  type="number"
                  min={10}
                  max={3600}
                  value={rules.speakingSeconds ?? ''}
                  onChange={(event) =>
                    change({ speakingSeconds: event.target.valueAsNumber || null })
                  }
                />
              </Field>
              <Field
                id="minutesDays"
                label={t('configurations.assembly.minutesDays')}
                hint={t('configurations.assembly.sources.minutesDays')}
              >
                <Input
                  id="minutesDays"
                  type="number"
                  min={0}
                  max={365}
                  required
                  value={rules.minutesDays}
                  onChange={(event) => change({ minutesDays: event.target.valueAsNumber || 0 })}
                />
              </Field>
            </div>
          </fieldset>
          {updateConfig.error && <Alert variant="error">{errorMessage(updateConfig.error)}</Alert>}
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={updateConfig.isPending}>
            {t('common.save')}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
