import type { ApplicationDto } from '@ga-app/shared';
import { DocumentRows } from '@/components/ui/document-rows';

export function ApplicationContent({ application }: { application: ApplicationDto }) {
  return (
    <div className="space-y-3">
      <p className="text-base break-words whitespace-pre-wrap">{application.motivation}</p>
      {application.attachments.length > 0 && (
        <DocumentRows
          documents={application.attachments.map(
            ({ expectedAttachmentName, originalName, url }) => ({
              id: expectedAttachmentName,
              title: expectedAttachmentName,
              url,
              extension: originalName.split('.').at(-1)?.toLowerCase() ?? null,
              note: originalName,
            }),
          )}
        />
      )}
    </div>
  );
}
