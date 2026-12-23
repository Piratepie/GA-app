import { formatUserOrigin, type MotionDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { usePublicConfig } from '@/lib/PublicConfigContext';

/** Shows nothing when only the chair may know who made the proposal. */
export function MotionAuthor({ motion, className }: { motion: MotionDto; className?: string }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  if (!motion.name) return null;
  const origin = motion.user && formatUserOrigin(motion.user, config.usersOriginDisplay);
  return (
    <p className={className}>
      {t('agenda.motions.by', { name: [motion.name, origin].filter(Boolean).join(', ') })}
    </p>
  );
}
