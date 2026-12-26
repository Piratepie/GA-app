import type { AdminConfiguration, UsersOriginDisplay } from '@ga-app/shared';
import { RotateCcw, Upload } from 'lucide-react';
import { type FormEvent, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EsnBrandMark } from '@/components/ui/EsnBrandMark';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { ApiError, apiUploadImage } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { getSupportedTimezones } from '@/lib/timezones';
import { useUpdateConfig } from '../api';
import { SettingGroup, SettingRow } from '../SettingRows';

type General = Pick<
  AdminConfiguration,
  | 'appTitle'
  | 'appSubtitle'
  | 'supportEmail'
  | 'timezone'
  | 'usersOriginDisplay'
  | 'votingEntityLabel'
  | 'legalEntityName'
  | 'privacyPolicyUrl'
  | 'appLogoMediaId'
  | 'appLogoDarkMediaId'
>;

export function GeneralBrandingTab({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();
  const timezones = useMemo(() => getSupportedTimezones(), []);

  // Only what somebody changed here, so that another administrator's change stays.
  const [changes, setChanges] = useState<Partial<General>>({});
  const values = { ...config, ...changes };
  const change = (patch: Partial<General>) => setChanges((prev) => ({ ...prev, ...patch }));
  const [uploadingSlot, setUploadingSlot] = useState<'light' | 'dark' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const uploadLogo = async (slot: 'light' | 'dark', file: File) => {
    setErrorMessage(null);
    setUploadingSlot(slot);
    try {
      const uploaded = await apiUploadImage(file);
      change({ [slot === 'light' ? 'appLogoMediaId' : 'appLogoDarkMediaId']: uploaded.id });
      notify(t('configurations.general.logoUploaded'), 'info');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Logo upload failed');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!values.appTitle.trim()) {
      setErrorMessage('Application title is required.');
      return;
    }

    try {
      await updateConfig.mutateAsync(changes);
      setChanges({});
      notify(t('configurations.savedSuccess'), 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Failed to save general settings.');
      }
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-8">
      <SettingGroup title={t('configurations.general.nameTitle')}>
        <SettingRow
          id="cfg-app-title"
          label={t('configurations.general.appTitle')}
          hint={t('configurations.general.appTitleHint')}
          isWide
        >
          <Input
            id="cfg-app-title"
            value={values.appTitle}
            onChange={(event) => change({ appTitle: event.target.value })}
            required
            maxLength={120}
          />
        </SettingRow>
        <SettingRow
          id="cfg-app-subtitle"
          label={t('configurations.general.appSubtitle')}
          hint={t('configurations.general.appSubtitleHint')}
          isWide
        >
          <Input
            id="cfg-app-subtitle"
            value={values.appSubtitle}
            onChange={(event) => change({ appSubtitle: event.target.value })}
            maxLength={240}
          />
        </SettingRow>
        <LogoRow
          name={t('configurations.general.lightLogo')}
          mediaId={values.appLogoMediaId}
          previewClassName="bg-white"
          isUploading={uploadingSlot !== null}
          onUpload={(file) => void uploadLogo('light', file)}
          onReset={() => change({ appLogoMediaId: null })}
        />
        <LogoRow
          name={t('configurations.general.darkLogo')}
          mediaId={values.appLogoDarkMediaId}
          previewClassName="dark bg-background"
          isUploading={uploadingSlot !== null}
          onUpload={(file) => void uploadLogo('dark', file)}
          onReset={() => change({ appLogoDarkMediaId: null })}
        />
      </SettingGroup>

      <SettingGroup
        title={t('configurations.general.contactTitle')}
        text={t('configurations.general.contactText')}
      >
        <SettingRow
          id="cfg-legal-entity"
          label={t('configurations.general.legalEntityName')}
          hint={t('configurations.general.legalEntityNameHint')}
          isWide
        >
          <Input
            id="cfg-legal-entity"
            value={values.legalEntityName}
            onChange={(event) => change({ legalEntityName: event.target.value })}
            maxLength={160}
          />
        </SettingRow>
        <SettingRow
          id="cfg-support-email"
          label={t('configurations.general.supportEmail')}
          hint={t('configurations.general.supportEmailHint')}
          isWide
        >
          <Input
            id="cfg-support-email"
            value={values.supportEmail}
            onChange={(event) => change({ supportEmail: event.target.value })}
            type="email"
            placeholder="assembly@example.org"
          />
        </SettingRow>
        <SettingRow
          id="cfg-privacy-url"
          label={t('configurations.general.privacyPolicyUrl')}
          hint={t('configurations.general.privacyPolicyUrlHint')}
          isWide
        >
          <Input
            id="cfg-privacy-url"
            value={values.privacyPolicyUrl}
            onChange={(event) => change({ privacyPolicyUrl: event.target.value })}
            type="url"
            placeholder="https://example.org/privacy"
          />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t('configurations.general.displayTitle')}>
        <SettingRow
          id="cfg-timezone"
          label={t('configurations.general.timezone')}
          hint={t('configurations.general.timezoneHint')}
          isWide
        >
          <Select
            id="cfg-timezone"
            value={values.timezone}
            onChange={(event) => change({ timezone: event.target.value })}
          >
            {timezones.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </Select>
        </SettingRow>
        <SettingRow
          id="cfg-origin-display"
          label={t('configurations.general.usersOriginDisplay')}
          hint={t('configurations.general.usersOriginDisplayHint')}
          isWide
        >
          <Select
            id="cfg-origin-display"
            value={values.usersOriginDisplay}
            onChange={(event) =>
              change({ usersOriginDisplay: event.target.value as UsersOriginDisplay })
            }
          >
            <option value="section">{t('configurations.general.originSection')}</option>
            <option value="country">{t('configurations.general.originCountry')}</option>
            <option value="both">{t('configurations.general.originBoth')}</option>
          </Select>
        </SettingRow>
        <SettingRow
          id="cfg-voting-entity"
          label={t('configurations.general.votingEntityLabel')}
          hint={t('configurations.general.votingEntityLabelHint')}
          isWide
        >
          <Input
            id="cfg-voting-entity"
            value={values.votingEntityLabel}
            onChange={(event) => change({ votingEntityLabel: event.target.value })}
            required
            maxLength={60}
          />
        </SettingRow>
      </SettingGroup>

      {errorMessage && <Alert variant="error">{errorMessage}</Alert>}
      <Button type="submit" disabled={updateConfig.isPending}>
        {updateConfig.isPending ? t('common.saving') : t('common.save')}
      </Button>
    </form>
  );
}

function LogoRow({
  name,
  mediaId,
  previewClassName,
  isUploading,
  onUpload,
  onReset,
}: {
  name: string;
  mediaId: string | null;
  previewClassName: string;
  isUploading: boolean;
  onUpload: (file: File) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const fileInput = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-4 px-4 py-3">
      <div
        className={cn(
          'flex h-20 w-32 shrink-0 items-center justify-center rounded-lg border border-border p-3',
          previewClassName,
        )}
      >
        {mediaId ? (
          <img
            src={apiUrl(`/media/images/${mediaId}?thumb=true`)}
            alt=""
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <EsnBrandMark className="h-10 w-10" />
        )}
      </div>
      <p className="min-w-40 flex-1 text-sm font-semibold">{name}</p>
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        aria-label={name}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onUpload(file);
        }}
      />
      <div className="flex flex-wrap gap-2">
        {mediaId && (
          <Button
            variant="ghost"
            aria-label={`${t('configurations.general.resetLogo')}: ${name}`}
            onClick={onReset}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t('configurations.general.resetLogo')}
          </Button>
        )}
        <Button
          variant="outline"
          disabled={isUploading}
          aria-label={`${t('configurations.general.uploadLogo')}: ${name}`}
          onClick={() => fileInput.current?.click()}
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          {t('configurations.general.uploadLogo')}
        </Button>
      </div>
    </div>
  );
}
