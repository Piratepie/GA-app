import type { CommunicationSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { ArticleCard } from './components';

/** One large article and four rows of two or three. */
export const ARTICLES_PER_PAGE = '13';

/** The first article large, the others in rows below it. */
export function ArticleGrid({ articles }: { articles: CommunicationSummaryDto[] }) {
  const { t } = useTranslation();
  const [lead, ...rest] = articles;
  if (!lead) return <p className="py-8 text-sm text-muted-foreground">{t('news.empty')}</p>;
  return (
    <>
      <ArticleCard article={lead} isLead />
      {rest.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((article) => (
            <li key={article.id}>
              <ArticleCard article={article} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
