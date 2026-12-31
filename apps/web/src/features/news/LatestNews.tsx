import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Section } from '@/components/layout/Section';
import { buttonVariants } from '@/components/ui/button';
import { NotLoaded } from '@/components/ui/not-loaded';
import { ShortRows } from '@/components/ui/rows';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useArticles } from './queries';

/** The newest articles, for the dashboard. */
export function LatestNews() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { data, error } = useArticles({ pageSize: '3' });
  const latest = data?.communications ?? [];
  return (
    <Section
      title={t('news.latest')}
      actions={
        <Link to="/news" className={buttonVariants({ variant: 'link' })}>
          {t('news.all')}
        </Link>
      }
    >
      {!data && <NotLoaded error={error} className="h-24" />}
      {latest.length > 0 && (
        <ShortRows
          opensWindow
          className="max-sm:[&>li:nth-child(n+2)]:hidden"
          items={latest.map((article) => ({
            id: article.id,
            to: `/news/${article.id}`,
            title: article.name,
            note:
              !article.isDraft && !article.isScheduled && formatDate(article.date, config.timezone),
          }))}
        />
      )}
      {data && latest.length === 0 && (
        <p className="py-2 text-sm text-muted-foreground">{t('news.empty')}</p>
      )}
    </Section>
  );
}
