import { type ApplicationDto, formatUserOrigin } from '@ga-app/shared';
import { Check, Lock } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCategoryOptions } from '@/lib/useCategoryOptions';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useCreateTopicFromApplication } from './api';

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
  const errorMessage = useErrorMessage();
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
  const mustApprove = application.status !== 'APPROVED';
  const { error, isPending } = createTopic;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const topic = await createTopic.mutateAsync({
        applicationId: application.id,
        categoryId,
        eventId,
        publicFileIds,
        ...(mustApprove && { approval: { reviewMessage: t('opportunities.topicMessage') } }),
      });
      navigate(`/topics/${topic.id}/edit`);
    } catch {
      // Shown below through `error`
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('opportunities.makeTopicTitle', { name: applicant.name })}</DialogTitle>
        <DialogDescription>{t('opportunities.makeTopicText')}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(event) => void submit(event)}>
          <Field id="topic-category" label={t('topics.filters.category')}>
            <Select
              id="topic-category"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              required
            >
              <option value="">{t('common.choose')}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="topic-event" label={t('topics.filters.event')}>
            <Select
              id="topic-event"
              value={eventId}
              onChange={(event) => setEventId(event.target.value)}
              required
            >
              <option value="">{t('common.choose')}</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
            </Select>
          </Field>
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
          {privateFiles.length > 0 && (
            <section aria-labelledby="stays-private" className="space-y-1 px-4">
              <h3 id="stays-private" className="text-sm font-medium">
                {t('opportunities.staysPrivate')}
              </h3>
              <ul>
                {privateFiles.map(({ mediaFileId, expectedAttachmentName, originalName }) => (
                  <li key={mediaFileId} className="flex min-h-11 items-center gap-3 text-base">
                    <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">
                      {expectedAttachmentName} ({originalName})
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {mustApprove && <p className="text-base">{t('opportunities.alsoApproves')}</p>}
          {error && <Alert variant="error">{errorMessage(error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isPending}>
              {t(mustApprove ? 'opportunities.approveAndCreate' : 'opportunities.createDraft')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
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
