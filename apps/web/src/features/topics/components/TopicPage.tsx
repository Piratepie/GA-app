import type { TopicDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BackLink } from '@/components/layout/BackLink';
import { usePageTitle } from '@/lib/usePageTitle';
import { TopicView } from './TopicView';

export function TopicPage({ topic, children }: { topic: TopicDto; children?: ReactNode }) {
  const { t } = useTranslation();
  usePageTitle(topic.name);
  return (
    <div className="space-y-3">
      <BackLink to="/topics">{t('topics.back')}</BackLink>
      <TopicView topic={topic}>{children}</TopicView>
    </div>
  );
}
