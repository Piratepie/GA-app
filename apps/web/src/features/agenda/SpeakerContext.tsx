import type { SpeakerDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { DetailDialog } from '@/components/ui/detail-dialog';

/** Opens a waiting speaker's context without expanding the queue. */
export function SpeakerContext({ speaker }: { speaker: SpeakerDto }) {
  const { t } = useTranslation();
  if (!speaker.context) return null;
  return (
    <DetailDialog
      title={speaker.title || speaker.name}
      label={t('agenda.moreContext')}
      accessibleLabel={t('agenda.moreContextFor', { title: speaker.title || speaker.name })}
      variant="link"
      className="max-w-full justify-start px-0 text-start whitespace-normal"
    >
      <p className="break-words whitespace-pre-wrap">{speaker.context}</p>
    </DetailDialog>
  );
}
