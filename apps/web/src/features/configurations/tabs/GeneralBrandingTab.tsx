import type { AdminConfiguration, UsersOriginDisplay } from '@ga-app/shared';
import { RotateCcw, Upload } from 'lucide-react';
import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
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
import { EsnBrandMark } from '@/components/ui/EsnBrandMark';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { ApiError, apiUploadImage } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';
import { getSupportedTimezones } from '@/lib/timezones';
import { toUpdateConfigurationPayload, useUpdateConfig } from '../api';

export function GeneralBrandingTab({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();
  const timezones = useMemo(() => getSupportedTimezones(), []);

  const [appTitle, setAppTitle] = useState(config.appTitle);
  const [appSubtitle, setAppSubtitle] = useState(config.appSubtitle);
  const [supportEmail, setSupportEmail] = useState(config.supportEmail);
  const [timezone, setTimezone] = useState(config.timezone);
  const [usersOriginDisplay, setUsersOriginDisplay] = useState<UsersOriginDisplay>(
    config.usersOriginDisplay,
  );
  const [votingEntityLabel, setVotingEntityLabel] = useState(config.votingEntityLabel);
  const [legalEntityName, setLegalEntityName] = useState(config.legalEntityName);
  const [privacyPolicyUrl, setPrivacyPolicyUrl] = useState(config.privacyPolicyUrl);
  const [appLogoMediaId, setAppLogoMediaId] = useState<string | null>(config.appLogoMediaId);
  const [appLogoDarkMediaId, setAppLogoDarkMediaId] = useState<string | null>(
    config.appLogoDarkMediaId,
  );
  const [uploadingSlot, setUploadingSlot] = useState<'light' | 'dark' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const lightInputRef = useRef<HTMLInputElement | null>(null);
  const darkInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setAppTitle(config.appTitle);
    setAppSubtitle(config.appSubtitle);
    setSupportEmail(config.supportEmail);
    setTimezone(config.timezone);
    setUsersOriginDisplay(config.usersOriginDisplay);
    setVotingEntityLabel(config.votingEntityLabel);
    setLegalEntityName(config.legalEntityName);
    setPrivacyPolicyUrl(config.privacyPolicyUrl);
    setAppLogoMediaId(config.appLogoMediaId);
    setAppLogoDarkMediaId(config.appLogoDarkMediaId);
  }, [config]);

  const handleFileChange = async (slot: 'light' | 'dark', event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setUploadingSlot(slot);
    try {
      const uploaded = await apiUploadImage(file);
      if (slot === 'light') {
        setAppLogoMediaId(uploaded.id);
      } else {
        setAppLogoDarkMediaId(uploaded.id);
      }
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

    if (!appTitle.trim()) {
      setErrorMessage('Application title is required.');
      return;
    }

    try {
      await updateConfig.mutateAsync(
        toUpdateConfigurationPayload(config, {
          appTitle: appTitle.trim(),
          appSubtitle: appSubtitle.trim(),
          supportEmail: supportEmail.trim(),
          timezone,
          usersOriginDisplay,
          votingEntityLabel: votingEntityLabel.trim() || 'Country',
          legalEntityName: legalEntityName.trim(),
          privacyPolicyUrl: privacyPolicyUrl.trim(),
          appLogoMediaId,
          appLogoDarkMediaId,
        }),
      );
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
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle>{t('configurations.general.brandingCardTitle')}</CardTitle>
          <CardDescription>{t('configurations.general.brandingCardDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cfg-app-title">{t('configurations.general.appTitle')}</Label>
            <Input
              id="cfg-app-title"
              value={appTitle}
              onChange={(e) => setAppTitle(e.target.value)}
              required
              maxLength={120}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cfg-app-subtitle">{t('configurations.general.appSubtitle')}</Label>
            <Input
              id="cfg-app-subtitle"
              value={appSubtitle}
              onChange={(e) => setAppSubtitle(e.target.value)}
              maxLength={240}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cfg-support-email">{t('configurations.general.supportEmail')}</Label>
            <Input
              id="cfg-support-email"
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              placeholder="assembly@example.org"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cfg-timezone">{t('configurations.general.timezone')}</Label>
            <Select
              id="cfg-timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            >
              {timezones.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cfg-origin-display">
              {t('configurations.general.usersOriginDisplay')}
            </Label>
            <Select
              id="cfg-origin-display"
              value={usersOriginDisplay}
              onChange={(e) => setUsersOriginDisplay(e.target.value as UsersOriginDisplay)}
            >
              <option value="section">{t('configurations.general.originSection')}</option>
              <option value="country">{t('configurations.general.originCountry')}</option>
              <option value="both">{t('configurations.general.originBoth')}</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cfg-voting-entity">
              {t('configurations.general.votingEntityLabel')}
            </Label>
            <Input
              id="cfg-voting-entity"
              value={votingEntityLabel}
              onChange={(e) => setVotingEntityLabel(e.target.value)}
              required
              maxLength={60}
            />
            <p className="text-xs text-muted-foreground">
              {t('configurations.general.votingEntityLabelHint')}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cfg-legal-entity">{t('configurations.general.legalEntityName')}</Label>
            <Input
              id="cfg-legal-entity"
              value={legalEntityName}
              onChange={(e) => setLegalEntityName(e.target.value)}
              maxLength={160}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cfg-privacy-url">{t('configurations.general.privacyPolicyUrl')}</Label>
            <Input
              id="cfg-privacy-url"
              type="url"
              value={privacyPolicyUrl}
              onChange={(e) => setPrivacyPolicyUrl(e.target.value)}
              placeholder="https://esn.org/privacy-policy"
            />
            <p className="text-xs text-muted-foreground">
              {t('configurations.general.privacyPolicyUrlHint')}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('configurations.general.logosCardTitle')}</CardTitle>
          <CardDescription>{t('configurations.general.logosCardDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3 rounded-lg border border-border p-4">
            <p className="text-sm font-semibold text-foreground">
              {t('configurations.general.lightLogo')}
            </p>
            <div className="flex h-28 items-center justify-center rounded-lg border border-border bg-white p-4">
              {appLogoMediaId ? (
                <img
                  src={apiUrl(`/media/images/${appLogoMediaId}?thumb=true`)}
                  alt="Light theme application logo preview"
                  className="max-h-20 max-w-full object-contain"
                />
              ) : (
                <EsnBrandMark className="h-14 w-14" />
              )}
            </div>
            <input
              ref={lightInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              aria-label={t('configurations.general.lightLogo')}
              onChange={(e) => void handleFileChange('light', e)}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={uploadingSlot !== null}
                onClick={() => lightInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {t('configurations.general.uploadLogo')}
              </Button>
              {appLogoMediaId && (
                <Button variant="ghost" size="sm" onClick={() => setAppLogoMediaId(null)}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  {t('configurations.general.resetLogo')}
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-border p-4">
            <p className="text-sm font-semibold text-foreground">
              {t('configurations.general.darkLogo')}
            </p>
            <div className="flex h-28 items-center justify-center rounded-lg dark border border-border bg-background p-4">
              {appLogoDarkMediaId ? (
                <img
                  src={apiUrl(`/media/images/${appLogoDarkMediaId}?thumb=true`)}
                  alt="Dark theme application logo preview"
                  className="max-h-20 max-w-full object-contain"
                />
              ) : (
                <EsnBrandMark className="h-14 w-14" />
              )}
            </div>
            <input
              ref={darkInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              aria-label={t('configurations.general.darkLogo')}
              onChange={(e) => void handleFileChange('dark', e)}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={uploadingSlot !== null}
                onClick={() => darkInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {t('configurations.general.uploadLogo')}
              </Button>
              {appLogoDarkMediaId && (
                <Button variant="ghost" size="sm" onClick={() => setAppLogoDarkMediaId(null)}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  {t('configurations.general.resetLogo')}
                </Button>
              )}
            </div>
          </div>
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={updateConfig.isPending}>
            {updateConfig.isPending ? t('common.saving') : t('common.save')}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
