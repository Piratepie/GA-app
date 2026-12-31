import type { AdminConfiguration } from '@ga-app/shared';
import { RotateCcw, Upload } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { EsnBrandMark } from '@/components/ui/EsnBrandMark';
import { FileButton } from '@/components/ui/file-button';
import { FormTabs } from '@/components/ui/form-tabs';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { apiUrl } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { apiUploadImage } from '@/lib/uploads';
import { useAttempt } from '@/lib/useAttempt';
import { useUpdateConfig } from '../queries';
import { SettingGroup, SettingRow, SettingsSave } from '../SettingRows';

type General = Pick<
  AdminConfiguration,
  'legalEntityName' | 'privacyPolicyUrl' | 'appLogoMediaId' | 'appLogoDarkMediaId'
>;

export function GeneralBrandingTab({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();
  const [params] = useSearchParams();
  const [part, setPart] = useState(params.get('part') === 'contact' ? 'contact' : 'brand');

  // Only what somebody changed here, so that another administrator's change stays.
  const [changes, setChanges] = useState<Partial<General>>({});
  const values = { ...config, ...changes };
  const change = (patch: Partial<General>) => setChanges((prev) => ({ ...prev, ...patch }));
  const { isBusy, error, attempt } = useAttempt();

  const uploadLogo = (slot: 'light' | 'dark', file: File) =>
    attempt(async () => {
      const uploaded = await apiUploadImage(file);
      change({ [slot === 'light' ? 'appLogoMediaId' : 'appLogoDarkMediaId']: uploaded.id });
      notify(t('configurations.general.logoUploaded'), 'info');
    });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      await updateConfig.mutateAsync(changes);
      setChanges({});
      notify(t('configurations.savedSuccess'), 'success');
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormTabs
        value={part}
        onValueChange={setPart}
        sections={[
          {
            id: 'brand',
            label: t('configurations.general.brandTab'),
            content: (
              <div className="grid max-w-xl grid-cols-2 gap-3 sm:gap-6">
                <LogoRow
                  name={t('configurations.general.lightLogo')}
                  mediaId={values.appLogoMediaId}
                  previewClassName="bg-white"
                  isUploading={isBusy}
                  onUpload={(file) => void uploadLogo('light', file)}
                  onReset={() => change({ appLogoMediaId: null })}
                />
                <LogoRow
                  name={t('configurations.general.darkLogo')}
                  mediaId={values.appLogoDarkMediaId}
                  previewClassName="dark bg-background"
                  isUploading={isBusy}
                  onUpload={(file) => void uploadLogo('dark', file)}
                  onReset={() => change({ appLogoDarkMediaId: null })}
                />
              </div>
            ),
          },
          {
            id: 'contact',
            label: t('configurations.general.contactTab'),
            content: (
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
            ),
          },
        ]}
      />
      <SettingsSave
        dirty={Object.keys(changes).length > 0}
        saving={updateConfig.isPending}
        error={error}
      />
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
  return (
    <div className="min-w-0 space-y-2">
      <p className="text-sm font-semibold wrap-anywhere">{name}</p>
      <div
        className={cn(
          'flex h-20 items-center justify-center rounded-control ring-1 ring-border p-3',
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
        <FileButton
          variant="outline"
          disabled={isUploading}
          aria-label={`${t('configurations.general.uploadLogo')}: ${name}`}
          inputLabel={name}
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChoose={([file]) => onUpload(file)}
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          {t('configurations.general.uploadLogo')}
        </FileButton>
      </div>
    </div>
  );
}
