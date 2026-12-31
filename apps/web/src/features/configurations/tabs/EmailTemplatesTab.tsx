import type { EmailTemplateDto } from '@ga-app/shared';
import { Download, Eye, Pencil, Send } from 'lucide-react';
import { type FormEvent, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorAlert } from '@/components/ui/error-alert';
import { TextField } from '@/components/ui/fields';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Cell, RowActions, Rows, RowTitle } from '@/components/ui/rows';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { apiUrl } from '@/lib/basePath';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useEmailTemplatePreview, useEmailTemplates, useTestEmailTemplate } from '../queries';
import { EmailEditor } from './EmailEditor';
import { EmailExample } from './EmailExample';

type Mode = 'view' | 'edit' | 'test';
const actions = [
  { mode: 'view', Icon: Eye },
  { mode: 'edit', Icon: Pencil },
  { mode: 'test', Icon: Send },
] as const;

export function EmailTemplatesTab() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { data, error } = useEmailTemplates('en');
  const [selected, setSelected] = useState<{ template: EmailTemplateDto; mode: Mode } | null>(null);

  if (!data) return <NotLoaded error={error} />;
  if (!data.templates.length) return <EmptyState>{t('common.noResults')}</EmptyState>;

  return (
    <>
      <Rows
        items={data.templates.map((template) => ({ ...template, id: template.key }))}
        names={[t('columns.email'), t('columns.subject'), t('columns.changed'), '']}
        columns="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_7rem_9rem]"
      >
        {(template) => (
          <>
            <RowTitle>{template.title}</RowTitle>
            <Cell>{template.subject}</Cell>
            <Cell>
              {template.updatedByUserId && template.updatedAt
                ? formatDate(template.updatedAt, config.timezone)
                : t('configurations.emails.never')}
            </Cell>
            <RowActions>
              {actions.map(({ mode, Icon }) => {
                const label = t(`configurations.emails.actions.${mode}`);
                return (
                  <Button
                    key={mode}
                    variant="ghost"
                    size="icon"
                    aria-label={`${label}: ${template.title}`}
                    title={label}
                    aria-haspopup="dialog"
                    onClick={() => setSelected({ template, mode })}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </Button>
                );
              })}
            </RowActions>
          </>
        )}
      </Rows>
      {selected && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setSelected(null);
          }}
        >
          {selected.mode === 'view' && <EmailPreview template={selected.template} />}
          {selected.mode === 'edit' && (
            <EmailEditor template={selected.template} onDone={() => setSelected(null)} />
          )}
          {selected.mode === 'test' && (
            <TestEmail template={selected.template} onDone={() => setSelected(null)} />
          )}
        </Dialog>
      )}
    </>
  );
}

function EmailPreview({ template }: { template: EmailTemplateDto }) {
  const { t } = useTranslation();
  const { data, error } = useEmailTemplatePreview(template);
  const heading = useRef<HTMLDivElement>(null);
  return (
    <DialogContent className="max-w-3xl" bodyClassName="space-y-4 sm:p-6" initialFocus={heading}>
      <div ref={heading} tabIndex={-1} className="outline-none">
        <DialogTitle>{template.title}</DialogTitle>
        <DialogDescription>{t('configurations.emails.samplePreview')}</DialogDescription>
      </div>
      {data ? (
        <>
          <div className="rounded-control border border-border p-3 sm:p-4">
            <EmailExample example={data} />
          </div>
          <a
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-esn-cyan-text hover:underline"
            href={apiUrl(
              `/configurations/email-templates/${template.key}/${template.locale}/preview?download=true`,
            )}
            download
          >
            <Download className="size-4" aria-hidden="true" />
            {t('configurations.emails.downloadHtml')}
          </a>
        </>
      ) : (
        <NotLoaded error={error} className="h-28" />
      )}
    </DialogContent>
  );
}

function TestEmail({ template, onDone }: { template: EmailTemplateDto; onDone: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { notify } = useToast();
  const send = useTestEmailTemplate(template);
  const [recipient, setRecipient] = useState(user?.email ?? '');
  const id = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (send.isPending || !recipient.trim()) return;
    send.mutate(recipient.trim(), {
      onSuccess: ({ sentTo }) => {
        notify(t('configurations.emails.testSentSuccess', { email: sentTo }), 'success');
        onDone();
      },
    });
  };
  return (
    <DialogContent bodyClassName="space-y-3">
      <div>
        <DialogTitle>{t('configurations.emails.sendTest')}</DialogTitle>
        <DialogDescription>
          {t('configurations.emails.testDescription', { title: template.title })}
        </DialogDescription>
      </div>
      <form className="space-y-3" onSubmit={submit}>
        <TextField
          id={id}
          label={t('configurations.emails.recipientLabel')}
          type="email"
          autoComplete="email"
          required
          value={recipient}
          onChange={setRecipient}
        />
        <ErrorAlert error={send.error} />
        <Button type="submit" disabled={send.isPending}>
          {t(send.isPending ? 'configurations.emails.sending' : 'configurations.emails.sendTest')}
        </Button>
      </form>
    </DialogContent>
  );
}
