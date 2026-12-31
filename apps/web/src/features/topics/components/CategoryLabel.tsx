import type { TopicSummaryDto } from '@ga-app/shared';
import { Badge } from '@/components/ui/badge';
import { CATEGORY_COLOR_STYLES } from '@/lib/categoryColors';

/** The category of a topic, filled with the colour the team chose. */
export function CategoryLabel({ category }: { category: TopicSummaryDto['category'] }) {
  const { bg, fg, border } = CATEGORY_COLOR_STYLES[category.color];
  return (
    <Badge style={{ backgroundColor: bg, color: fg, borderColor: border }}>{category.name}</Badge>
  );
}
