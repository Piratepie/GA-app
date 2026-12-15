import type { EmailTemplateDto, EmailTemplatePreview } from '@ga-app/shared';
import { Download, Eye, Mail, Pencil, RotateCcw, Save } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/lib/api';
import {
  useEmailTemplates,
  usePreviewEmailTemplate,
  useResetEmailTemplate,
  useTestEmailTemplate,
  useUpdateEmailTemplate,
} from '../api';

export function EmailTemplatesTab() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const locale = 'en';

  const templatesQuery = useEmailTemplates(locale);
  const updateTemplate = useUpdateEmailTemplate();
  const resetTemplate = useResetEmailTemplate();
  const testEmail = useTestEmailTemplate();
  const previewMutation = usePreviewEmailTemplate();

  const [editing, setEditing] = useState<EmailTemplateDto | null>(null);
  const [subject, setSubject] = useState('');
  const [bodyMjml, setBodyMjml] = useState('');
  const [preview, setPreview] = useState<EmailTemplatePreview | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const openEditor = (tpl: EmailTemplateDto) => {
    setEditing(tpl);
    setSubject(tpl.subject);
    setBodyMjml(tpl.bodyMjml);
    setPreview(null);
    setErrorMessage(null);
  };

  const handleSave = async () => {
    if (!editing) return;
    setErrorMessage(null);
    try {
      const updated = await updateTemplate.mutateAsync({
        key: editing.key,
        locale: editing.locale,
        input: { subject, bodyMjml },
      });
      setEditing(updated);
      notify(t('configurations.emails.templateSaved'), 'success');
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : t('errors.INVALID_EMAIL_TEMPLATE'));
    }
  };

  const handlePreview = async () => {
    if (!editing) return;
    setErrorMessage(null);
    try {
      const data = await previewMutation.mutateAsync({
        key: editing.key,
        locale: editing.locale,
      });
      setPreview(data);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Preview failed');
    }
  };

  const handleDownloadHtml = () => {
    if (!editing || !preview) return;
    const blob = new Blob([preview.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${editing.key}-${editing.locale}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleSendTest = async () => {
    if (!editing) return;
    setErrorMessage(null);
    try {
      const res = await testEmail.mutateAsync({
        key: editing.key,
        locale: editing.locale,
      });
      notify(t('configurations.emails.testSentSuccess', { email: res.sentTo }), 'success');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to send test email');
    }
  };

  const handleResetConfirm = async () => {
    if (!editing) return;
    setErrorMessage(null);
    try {
      const reset = await resetTemplate.mutateAsync({
        key: editing.key,
        locale: editing.locale,
      });
      setEditing(reset);
      setSubject(reset.subject);
      setBodyMjml(reset.bodyMjml);
      setPreview(null);
      setConfirmResetOpen(false);
      notify(t('configurations.emails.templateReset'), 'success');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to reset template');
    }
  };

  if (templatesQuery.isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }

  const templates = templatesQuery.data?.templates ?? [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t('configurations.emails.cardTitle')}</CardTitle>
          <CardDescription>{t('configurations.emails.cardDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {templates.map((tpl) => (
            <div
              key={tpl.key}
              className="flex flex-col justify-between gap-3 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{tpl.title}</span>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {tpl.key}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{tpl.description}</p>
                <p className="text-xs text-foreground">
                  <span className="text-muted-foreground">Subject:</span> {tpl.subject}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => openEditor(tpl)}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                {t('common.edit')}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-3xl">
          {editing && (
            <div className="space-y-4">
              <div>
                <DialogTitle>{editing.title}</DialogTitle>
                <DialogDescription>
                  <code>{editing.key}</code> ({editing.locale}) — {editing.description}
                </DialogDescription>
              </div>

              {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

              <div className="space-y-1.5">
                <Label htmlFor="tpl-subject">{t('configurations.emails.subjectLabel')}</Label>
                <Input
                  id="tpl-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  {t('configurations.emails.variablesHint')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {editing.availableVariables.map((v) => (
                    <Button
                      key={v}
                      variant="secondary"
                      size="sm"
                      onClick={() => setBodyMjml((prev) => `${prev}\n{{${v}}}`)}
                      className="font-mono text-xs"
                    >
                      {`{{${v}}}`}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tpl-body">{t('configurations.emails.bodyMjmlLabel')}</Label>
                <Textarea
                  id="tpl-body"
                  value={bodyMjml}
                  onChange={(e) => setBodyMjml(e.target.value)}
                  className="min-h-64 font-mono text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button onClick={() => void handleSave()} disabled={updateTemplate.isPending}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {t('configurations.emails.saveTemplate')}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void handlePreview()}
                  disabled={previewMutation.isPending}
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  {t('common.preview')}
                </Button>
                {preview && (
                  <Button variant="outline" onClick={handleDownloadHtml}>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {t('common.download')}
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={() => void handleSendTest()}
                  disabled={testEmail.isPending}
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  {t('configurations.emails.sendTest')}
                </Button>
                <Button variant="ghost" onClick={() => setConfirmResetOpen(true)}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  {t('configurations.emails.resetDefault')}
                </Button>
              </div>

              {preview && (
                <div className="space-y-2 rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs font-semibold text-foreground">
                    {t('configurations.emails.previewTitle')}: {preview.subject}
                  </p>
                  <iframe
                    title="Email HTML preview"
                    sandbox=""
                    srcDoc={preview.html}
                    className="h-80 w-full rounded border border-border bg-white"
                  />
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={confirmResetOpen} onOpenChange={setConfirmResetOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle>{t('configurations.emails.resetConfirmTitle')}</DialogTitle>
          <DialogDescription>
            {t('configurations.emails.resetConfirmDescription')}
          </DialogDescription>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmResetOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleResetConfirm()}
              disabled={resetTemplate.isPending}
            >
              {t('common.confirm')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
