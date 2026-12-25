import type { SpeakerDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';

/** What somebody wants to speak about, such as "Question: Travel costs". */
export function SpeakerSubject({
  speaker,
  className,
}: {
  speaker: SpeakerDto;
  className?: string;
}) {
  const { t } = useTranslation();
  if (!speaker.title) return null;
  return (
    <p className={className}>
      {speaker.kind && <span className="font-bold">{t(`agenda.kinds.${speaker.kind}`)}: </span>}
      <span className="break-words">{speaker.title}</span>
    </p>
  );
}
