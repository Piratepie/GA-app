import type { AttachmentLinkDto } from '@ga-app/shared';
import { FileText } from 'lucide-react';
import { formatFileSize } from '@/lib/fileSize';

export function AttachmentList({ attachments }: { attachments: AttachmentLinkDto[] }) {
  return (
    <ul className="space-y-2">
      {attachments.map((attachment) => (
        <li key={attachment.mediaFileId}>
          <a
            href={attachment.url}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-esn-cyan-text underline-offset-4 hover:underline"
          >
            <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="break-words">{attachment.label}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {attachment.extension.toUpperCase()}, {formatFileSize(attachment.sizeBytes)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
