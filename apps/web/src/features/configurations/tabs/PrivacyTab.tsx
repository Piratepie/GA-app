import { type AdminConfiguration, formatUserOrigin, type UserSummaryDto } from '@ga-app/shared';
import { useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiDelete } from '@/lib/api';
import { formatDate } from '@/lib/dates';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { toUpdateConfigurationPayload, usePostponeDeletion, useUpdateConfig } from '../api';
import { MemberSearch } from '../MemberSearch';
import { SettingGroup, SettingRow } from '../SettingRows';

export function PrivacyTab({ config }: { config: AdminConfiguration }) {
  return (
    <div className="space-y-8">
      <PeriodsForm config={config} />
      <SmallGroupsCard config={config} />
      <RemoveMemberCard />
    </div>
  );
}

/** What each choice is in months. Without `canKeep`, there is always an end. */
const PERIODS = [
  { key: 'personalDataRetentionMonths', name: 'retention', months: [6, 12, 24, 36] },
  { key: 'voterAddressMonths', name: 'address', months: [3, 6, 12, 24, 36] },
  { key: 'unusedAccountMonths', name: 'accounts', months: [24, 36, 60], canKeep: true },
  { key: 'activityLogMonths', name: 'log', months: [24, 36, 60, 120] },
] as const satisfies readonly {
  key: keyof AdminConfiguration;
  name: string;
  months: readonly number[];
  canKeep?: boolean;
}[];

function PeriodsForm({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();
  const postpone = usePostponeDeletion();
  const errorMessage = useErrorMessage();
  const [changes, setChanges] = useState<
    Partial<Pick<AdminConfiguration, (typeof PERIODS)[number]['key']>>
  >({});
  const [confirming, setConfirming] = useState(false);
  const from = config.personalDataDeletionFrom;
  const values = { ...config, ...changes };
  const isChanged = PERIODS.some(({ key }) => values[key] !== config[key]);

  const save = async () => {
    await updateConfig.mutateAsync(toUpdateConfigurationPayload(config, changes));
    setChanges({});
    notify(t('configurations.savedSuccess'), 'success');
  };
  const postponeDeletion = () =>
    postpone.mutate(undefined, {
      onSuccess: ({ personalDataDeletionFrom: until }) =>
        until &&
        notify(
          t('configurations.privacy.postponed', { date: formatDate(until, config.timezone) }),
          'success',
        ),
      onError: (error) => notify(errorMessage(error), 'error'),
    });

  return (
    <div className="space-y-4">
      <SettingGroup
        title={t('configurations.privacy.retentionTitle')}
        text={t('configurations.privacy.retentionDescription')}
      >
        <div className="space-y-3 bg-surface p-4 text-sm">
          <p>
            {!from
              ? t('configurations.privacy.retentionNone')
              : t(
                  new Date(from) > new Date()
                    ? 'configurations.privacy.retentionPlanned'
                    : 'configurations.privacy.retentionActive',
                  { date: formatDate(from, config.timezone) },
                )}
          </p>
          <p>{t('configurations.privacy.retentionQuiet')}</p>
          {from && (
            <Button variant="outline" disabled={postpone.isPending} onClick={postponeDeletion}>
              {t('configurations.privacy.postpone')}
            </Button>
          )}
        </div>
        {PERIODS.map((period) => {
          const saved = config[period.key];
          // A period that was set through the API stays available.
          const options = [...new Set([...period.months, ...(saved ? [saved] : [])])].sort(
            (a, b) => a - b,
          );
          return (
            <SettingRow
              key={period.key}
              id={period.key}
              label={t(`configurations.privacy.${period.name}Label`)}
              hint={t(`configurations.privacy.${period.name}Hint`)}
              isWide
            >
              <Select
                id={period.key}
                value={values[period.key] ?? ''}
                onChange={(event) =>
                  setChanges({ ...changes, [period.key]: Number(event.target.value) || null })
                }
              >
                {options.map((count) => (
                  <option key={count} value={count}>
                    {t('configurations.privacy.months', { count })}
                  </option>
                ))}
                {'canKeep' in period && (
                  <option value="">{t('configurations.privacy.accountsKeep')}</option>
                )}
              </Select>
            </SettingRow>
          );
        })}
      </SettingGroup>
      <Button disabled={!isChanged} onClick={() => setConfirming(true)}>
        {t('common.save')}
      </Button>
      <ConfirmDialog
        open={confirming}
        title={t('configurations.privacy.retentionConfirmTitle')}
        description={t('configurations.privacy.retentionConfirmText')}
        confirmLabel={t('common.save')}
        destructive
        onConfirm={save}
        onClose={() => setConfirming(false)}
      />
    </div>
  );
}

function SmallGroupsCard({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();
  const errorMessage = useErrorMessage();
  const current = String(config.statisticsSmallestGroup);
  const [size, setSize] = useState(current);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    await updateConfig.mutateAsync(
      toUpdateConfigurationPayload(config, { statisticsSmallestGroup: Number(size) }),
    );
    notify(t('configurations.savedSuccess'), 'success');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('configurations.privacy.smallGroupsTitle')}</CardTitle>
        <CardDescription>{t('configurations.privacy.smallGroupsDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={(event) => void save(event).catch(() => {})}>
          <div className="max-w-sm">
            <Field
              id="smallest-group"
              label={t('configurations.privacy.smallestGroup')}
              hint={t('configurations.privacy.smallestGroupHint')}
            >
              <Input
                id="smallest-group"
                type="number"
                inputMode="numeric"
                required
                min={1}
                max={50}
                value={size}
                onChange={(event) => setSize(event.target.value)}
              />
            </Field>
          </div>
          {updateConfig.error && <Alert variant="error">{errorMessage(updateConfig.error)}</Alert>}
          <Button type="submit" disabled={size === current || updateConfig.isPending}>
            {t('configurations.privacy.saveSmallestGroup')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function RemoveMemberCard() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [member, setMember] = useState<UserSummaryDto | null>(null);
  const [confirming, setConfirming] = useState(false);

  const remove = async () => {
    if (!member) return;
    await apiDelete(`/users/${encodeURIComponent(member.id)}`);
    notify(t('configurations.privacy.removed', { name: member.name }), 'success');
    setMember(null);
    // Their name can be on any screen.
    await queryClient.invalidateQueries();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('configurations.privacy.removeTitle')}</CardTitle>
        <CardDescription>{t('configurations.privacy.removeDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <MemberSearch id="privacy-member" selected={member} onSelect={setMember} />
        {member && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
            <p className="text-sm">
              <span className="font-semibold">{member.name}</span>{' '}
              <span className="text-muted-foreground">
                {[member.id, formatUserOrigin(member, 'both')].filter(Boolean).join(', ')}
              </span>
            </p>
            <Button variant="destructive" onClick={() => setConfirming(true)}>
              {t('configurations.privacy.remove')}
            </Button>
          </div>
        )}
        <ConfirmDialog
          open={confirming}
          title={t('configurations.privacy.removeConfirmTitle', { name: member?.name })}
          description={t('configurations.privacy.removeConfirmText')}
          confirmLabel={t('configurations.privacy.remove')}
          destructive
          onConfirm={remove}
          onClose={() => setConfirming(false)}
        />
      </CardContent>
    </Card>
  );
}
