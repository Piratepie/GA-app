import type { TopicSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';

/** The next moment at which something changes by itself: published, open or closed. */
export function useNextMoment() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  return (topic: TopicSummaryDto): string | null => {
    const time = (iso: string) => ({ time: formatDateTime(iso, config.timezone) });
    if (topic.archivedAt) return null;
    if (topic.isDraft && topic.publishedSince) {
      return t('publish.from', time(topic.publishedSince));
    }
    if (topic.willOpenAt) return t('topics.opensAt', time(topic.willOpenAt));
    if (!topic.isClosed && topic.willCloseAt) {
      return t('topics.openUntil', time(topic.willCloseAt));
    }
    return null;
  };
}
