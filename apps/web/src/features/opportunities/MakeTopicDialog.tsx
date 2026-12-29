import { type ApplicationDto, ApplicationStatus, formatUserOrigin } from '@ga-app/shared';
import { Check, Lock } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { SelectField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCategoryOptions } from '@/lib/useCategoryOptions';
import { useEventOptions } from '@/lib/useEventOptions';
import { useCreateTopicFromApplication } from './queries';

/** Makes a draft Q&A topic of an application, after showing what becomes public. */
export function MakeTopicDialog({
  application,
  onClose,
}: {
  application: ApplicationDto;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const categories = useCategoryOptions();
  const events = useEventOptions();
  const createTopic = useCreateTopicFromApplication();
  const [categoryId, setCategoryId] = useState('');
  const [eventId, setEventId] = useState('');
  const { config } = usePublicConfig();
  const { applicant, attachments } = application;
  const publicFiles = attachments.filter((file) => file.isPublic);
  const privateFiles = attachments.filter((file) => !file.isPublic);
  const [publicFileIds, setPublicFileIds] = useState(() =>
    publicFiles.map((file) => file.mediaFileId),
  );
  const mustApprove = application.status !== ApplicationStatus.APPROVED;
  const choose = { id: '', name: t('common.choose') };

  const submit = async () => {
    const topic = await createTopic.mutateAsync({
      applicationId: application.id,
      categoryId,
      eventId,
      publicFileIds,
      ...(mustApprove && { approval: { reviewMessage: t('opportunities.topicMessage') } }),
    });
    navigate(`/topics/${topic.id}/edit`);
  };
  return (
    <FormDialog
      title={t('opportunities.makeTopicTitle', { name: applicant.name })}
      description={t('opportunities.makeTopicText')}
      submitLabel={t(mustApprove ? 'opportunities.approveAndCreate' : 'opportunities.createDraft')}
      onSubmit={submit}
      onClose={onClose}
    >
      <SelectField
        id="topic-category"
        label={t('topics.filters.category')}
        value={categoryId}
        options={[choose, ...categories]}
        onChange={setCategoryId}
        required
      />
      <SelectField
        id="topic-event"
        label={t('topics.filters.event')}
        value={eventId}
        options={[choose, ...events]}
        onChange={setEventId}
        required
      />
      <fieldset className="space-y-1 rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-medium">{t('opportunities.becomesPublic')}</legend>
        <AlwaysPublic>
          {[applicant.name, formatUserOrigin(applicant, config.usersOriginDisplay)]
            .filter(Boolean)
            .join(', ')}
        </AlwaysPublic>
        <AlwaysPublic>{t('opportunities.wholeMotivation')}</AlwaysPublic>
        {publicFiles.map(({ mediaFileId, expectedAttachmentName, originalName }) => (
          <label
            key={mediaFileId}
            className="flex min-h-11 cursor-pointer items-center gap-3 text-base"
          >
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 accent-primary"
              checked={publicFileIds.includes(mediaFileId)}
              onChange={(event) =>
                setPublicFileIds((ids) =>
                  event.target.checked
                    ? [...ids, mediaFileId]
                    : ids.filter((id) => id !== mediaFileId),
                )
              }
            />
            <span className="min-w-0 break-words">
              {expectedAttachmentName} ({originalName})
            </span>
          </label>
        ))}
        {publicFiles.length > 0 && (
          <p className="text-sm text-muted-foreground">{t('opportunities.untickToHide')}</p>
        )}
      </fieldset>
      {privateFiles.length > 0 && <PrivateFiles files={privateFiles} />}
      {mustApprove && <p className="text-base">{t('opportunities.alsoApproves')}</p>}
    </FormDialog>
  );
}

function PrivateFiles({ files }: { files: ApplicationDto['attachments'] }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="stays-private" className="space-y-1 px-4">
      <h3 id="stays-private" className="text-sm font-medium">
        {t('opportunities.staysPrivate')}
      </h3>
      <ul>
        {files.map(({ mediaFileId, expectedAttachmentName, originalName }) => (
          <li key={mediaFileId} className="flex min-h-11 items-center gap-3 text-base">
            <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">
              {expectedAttachmentName} ({originalName})
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AlwaysPublic({ children }: { children: string }) {
  return (
    <p className="flex min-h-11 items-center gap-3 text-base">
      <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}
