import type { TopicSummaryDto } from '@ga-app/shared';
import { CATEGORY_COLOR_STYLES } from '@/lib/categoryColors';

/** The category of a topic, filled with the colour the team chose. */
export function CategoryLabel({ category }: { category: TopicSummaryDto['category'] }) {
  const { bg, fg, border } = CATEGORY_COLOR_STYLES[category.color];
  return (
    <span
      className="inline-flex min-w-0 max-w-full items-center rounded-control border px-2 text-sm leading-[1.375rem] font-semibold wrap-anywhere"
      style={{ backgroundColor: bg, color: fg, borderColor: border }}
    >
      {category.name}
    </span>
  );
}
