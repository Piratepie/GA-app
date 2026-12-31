import { type AdminConfiguration, formatUserOrigin, type UserSummaryDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { TextField } from '@/components/ui/fields';
import { TabSet } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { formatDate } from '@/lib/dates';
import { useNotifyError } from '@/lib/useNotifyError';
import { MemberSearch } from '../MemberSearch';
import { useDeleteMember, usePostponeDeletion, useUpdateConfig } from '../queries';
import { SettingChoice } from '../SettingChoice';
import { SettingGroup, SettingRow } from '../SettingRows';

export function PrivacyTab({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState('retention');
  return (
    <TabSet
      value={tab}
      onValueChange={setTab}
      tabs={[
        {
          id: 'retention',
          label: t('configurations.privacy.retentionTab'),
          content: <PeriodsForm config={config} />,
          keepMounted: true,
        },
        {
          id: 'statistics',
          label: t('statistics.title'),
          content: <SmallGroupsForm config={config} />,
          keepMounted: true,
        },
        {
          id: 'member',
          label: t('configurations.privacy.memberTab'),
          content: <RemoveMemberSection />,
        },
      ]}
    />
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
  const notifyError = useNotifyError();
  const [changes, setChanges] = useState<
    Partial<Pick<AdminConfiguration, (typeof PERIODS)[number]['key']>>
  >({});
  const [confirming, setConfirming] = useState(false);
  const from = config.personalDataDeletionFrom;
  const values = { ...config, ...changes };
  const isChanged = PERIODS.some(({ key }) => values[key] !== config[key]);

  const save = async () => {
    await updateConfig.mutateAsync(changes);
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
      onError: notifyError,
    });

  return (
    <div className="space-y-4">
      <SettingGroup
        title={t('configurations.privacy.retentionTitle')}
        text={t('configurations.privacy.retentionDescription')}
      >
        <div className="space-y-2 py-2.5 text-sm">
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
              <SettingChoice
                id={period.key}
                value={String(values[period.key] ?? '')}
                onChange={(value) =>
                  setChanges({ ...changes, [period.key]: Number(value) || null })
                }
                options={[
                  ...options.map((count) => ({
                    value: String(count),
                    label: t('configurations.privacy.months', { count }),
                  })),
                  ...('canKeep' in period
                    ? [{ value: '', label: t('configurations.privacy.accountsKeep') }]
                    : []),
                ]}
              />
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

function SmallGroupsForm({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();
  const current = String(config.statisticsSmallestGroup);
  const [edited, setEdited] = useState<string>();
  const size = edited ?? current;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    await updateConfig.mutateAsync({ statisticsSmallestGroup: Number(size) });
    setEdited(undefined);
    notify(t('configurations.savedSuccess'), 'success');
  };

  return (
    <PrivacySection
      id="privacy-small-groups"
      title={t('configurations.privacy.smallGroupsTitle')}
      description={t('configurations.privacy.smallGroupsDescription')}
    >
      <form className="min-w-0 space-y-4" onSubmit={(event) => void save(event).catch(() => {})}>
        <div className="max-w-sm">
          <TextField
            id="smallest-group"
            label={t('configurations.privacy.smallestGroup')}
            hint={t('configurations.privacy.smallestGroupHint')}
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={50}
            value={size}
            onChange={setEdited}
          />
        </div>
        <ErrorAlert error={updateConfig.error} />
        <Button type="submit" disabled={size === current || updateConfig.isPending}>
          {t('configurations.privacy.saveSmallestGroup')}
        </Button>
      </form>
    </PrivacySection>
  );
}

function RemoveMemberSection() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const deleteMember = useDeleteMember();
  const [member, setMember] = useState<UserSummaryDto | null>(null);
  const [confirming, setConfirming] = useState(false);

  const remove = async () => {
    if (!member) return;
    await deleteMember.mutateAsync(member.id);
    notify(t('configurations.privacy.removed', { name: member.name }), 'success');
    setMember(null);
  };

  return (
    <PrivacySection
      id="privacy-remove-member"
      title={t('configurations.privacy.removeTitle')}
      description={t('configurations.privacy.removeDescription')}
    >
      <div className="min-w-0 space-y-4">
        <MemberSearch id="privacy-member" selected={member} onSelect={setMember} />
        {member && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-danger-surface p-3">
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
      </div>
    </PrivacySection>
  );
}

/** What it is about at the left, and what somebody can do about it at the right. */
function PrivacySection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="grid items-start gap-4 lg:grid-cols-[minmax(10rem,1fr)_minmax(0,3fr)] lg:gap-7"
    >
      <div className="space-y-1">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}
