import type { ApplicationDto } from '@ga-app/shared';
import { FileText } from 'lucide-react';

export function ApplicationContent({ application }: { application: ApplicationDto }) {
  return (
    <div className="space-y-3">
      <p className="text-base break-words whitespace-pre-wrap">{application.motivation}</p>
      {application.attachments.length > 0 && (
        <ul className="space-y-1">
          {application.attachments.map((file) => (
            <li key={file.expectedAttachmentName}>
              <a
                href={file.url}
                className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-esn-cyan-text underline-offset-4 hover:underline"
              >
                <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="break-all">
                  {file.expectedAttachmentName} ({file.originalName})
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
