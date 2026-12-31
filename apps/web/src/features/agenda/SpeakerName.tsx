import { formatUserOrigin, type SpeakerDto, SpeakerRequestType } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { usePublicConfig } from '@/lib/PublicConfigContext';

/** The name, where somebody is from, and why they come before others. */
export function SpeakerName({ speaker }: { speaker: SpeakerDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const origin = speaker.user && formatUserOrigin(speaker.user, config.usersOriginDisplay);
  const details = [
    origin,
    speaker.type !== SpeakerRequestType.SPEAK && t(`agenda.types.${speaker.type}`),
  ];
  return (
    <span className="min-w-0 break-words">
      <span className="font-semibold">{speaker.name}</span>
      {details.filter(Boolean).map((detail) => (
        <span key={String(detail)} className="block text-[max(0.75em,0.8125rem)] opacity-90">
          {detail}
        </span>
      ))}
    </span>
  );
}
