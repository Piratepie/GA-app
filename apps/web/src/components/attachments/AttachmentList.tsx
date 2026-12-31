import type { AttachmentLinkDto } from '@ga-app/shared';
import { DocumentRows } from '@/components/ui/document-rows';
import { formatFileSize } from '@/lib/fileSize';

export function AttachmentList({ attachments }: { attachments: readonly AttachmentLinkDto[] }) {
  return (
    <DocumentRows
      documents={attachments.map(({ mediaFileId, label, url, extension, sizeBytes }) => ({
        id: mediaFileId,
        title: label,
        url,
        extension: extension.toLowerCase(),
        note: formatFileSize(sizeBytes),
      }))}
    />
  );
}
