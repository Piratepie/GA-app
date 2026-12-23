import type { AdminConfiguration, UserSummaryDto } from '@ga-app/shared';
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
import { useErrorMessage } from '@/lib/useErrorMessage';
import { toUpdateConfigurationPayload, useUpdateConfig } from '../api';
import { MemberSearch } from '../MemberSearch';

export function PrivacyTab({ config }: { config: AdminConfiguration }) {
  return (
    <div className="space-y-6">
      <RetentionCard config={config} />
      <SmallGroupsCard config={config} />
      <ActivityLogCard config={config} />
      <RemoveMemberCard />
    </div>
  );
}

const PERIODS = [6, 12, 24, 36];

function RetentionCard({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();
  const current = config.personalDataRetentionMonths;
  const [months, setMonths] = useState(current);
  const [confirming, setConfirming] = useState(false);
  // A period that was set through the API stays available.
  const periods = [...new Set([...PERIODS, ...(current ? [current] : [])])].sort((a, b) => a - b);

  const save = async () => {
    await updateConfig.mutateAsync(
      toUpdateConfigurationPayload(config, { personalDataRetentionMonths: months }),
    );
    notify(t('configurations.savedSuccess'), 'success');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('configurations.privacy.retentionTitle')}</CardTitle>
        <CardDescription>{t('configurations.privacy.retentionDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="max-w-sm">
          <Field id="retention-months" label={t('configurations.privacy.retentionLabel')}>
            <Select
              id="retention-months"
              value={months ?? ''}
              onChange={(event) => setMonths(Number(event.target.value) || null)}
            >
              <option value="">{t('configurations.privacy.keepAll')}</option>
              {periods.map((count) => (
                <option key={count} value={count}>
                  {t('configurations.privacy.months', { count })}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button disabled={months === current} onClick={() => setConfirming(true)}>
          {t('common.save')}
        </Button>
        <ConfirmDialog
          open={confirming}
          title={t('configurations.privacy.retentionConfirmTitle')}
          description={
            months === null
              ? t('configurations.privacy.retentionConfirmKeep')
              : t('configurations.privacy.retentionConfirmDelete', { count: months })
          }
          confirmLabel={t('common.save')}
          destructive={months !== null}
          onConfirm={save}
          onClose={() => setConfirming(false)}
        />
      </CardContent>
    </Card>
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

const LOG_PERIODS = [24, 36, 60, 120];

function ActivityLogCard({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();
  const errorMessage = useErrorMessage();
  const current = config.activityLogMonths;
  const [months, setMonths] = useState(current);
  const periods = [...new Set([...LOG_PERIODS, current])].sort((a, b) => a - b);

  const save = () =>
    updateConfig.mutate(toUpdateConfigurationPayload(config, { activityLogMonths: months }), {
      onSuccess: () => notify(t('configurations.savedSuccess'), 'success'),
      onError: (error) => notify(errorMessage(error), 'error'),
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('configurations.privacy.logTitle')}</CardTitle>
        <CardDescription>{t('configurations.privacy.logDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="max-w-sm">
          <Field id="log-months" label={t('configurations.privacy.logLabel')}>
            <Select
              id="log-months"
              value={months}
              onChange={(event) => setMonths(Number(event.target.value))}
            >
              {periods.map((count) => (
                <option key={count} value={count}>
                  {t('configurations.privacy.months', { count })}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button disabled={months === current || updateConfig.isPending} onClick={save}>
          {t('configurations.privacy.logSave')}
        </Button>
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
                {[member.id, member.section].filter(Boolean).join(', ')}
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
