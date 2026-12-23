import type { SpeakerDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

/** The context they wrote. Open for whoever speaks, so that the presenter can read along. */
export function SpeakerContext({
  speaker,
  isOpen = false,
  textClassName = 'whitespace-pre-wrap',
}: {
  speaker: SpeakerDto;
  isOpen?: boolean;
  textClassName?: string;
}) {
  const { t } = useTranslation();
  if (!speaker.context) return null;
  return (
    // The key folds or opens it again for the next speaker.
    <details key={speaker.id} open={isOpen}>
      <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-[max(0.75em,0.875rem)] font-medium">
        {t('agenda.moreContext')}
        <span className="sr-only">: {speaker.title}</span>
      </summary>
      <p className={cn('break-words', textClassName)}>{speaker.context}</p>
    </details>
  );
}
