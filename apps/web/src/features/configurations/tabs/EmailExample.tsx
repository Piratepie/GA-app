import type { EmailTemplatePreview } from '@ga-app/shared';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

export function EmailExample({ example }: { example: EmailTemplatePreview }) {
  const { t } = useTranslation();
  const documentHtml = useMemo(() => previewDocument(example.html), [example.html]);
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold wrap-anywhere">{example.subject}</p>
      {/* A new frame for another text: one that still loads can keep showing the old text. */}
      <iframe
        key={documentHtml}
        title={t('configurations.emails.previewTitle')}
        sandbox=""
        srcDoc={documentHtml}
        className="h-[min(48dvh,26rem)] w-full rounded-control bg-white"
      />
    </div>
  );
}

function previewDocument(html: string) {
  // Parse inertly: a preview must not contact a tracking URL or follow a real link.
  const template = document.createElement('template');
  template.innerHTML = html;
  for (const element of template.content.querySelectorAll('a[href], area[href]')) {
    element.removeAttribute('href');
  }
  for (const element of template.content.querySelectorAll('meta[http-equiv]')) {
    element.remove();
  }
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">${template.innerHTML}`;
}
