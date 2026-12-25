import { ListFilter } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button } from './button';

/**
 * Filters above a list. On a phone they fold away, so that the list itself is on the screen. With
 * `alwaysFolds` they do that on a large screen too, for a list that most people read as it is.
 */
export function FilterPanel({
  search,
  activeCount,
  alwaysFolds = false,
  className,
  children,
}: {
  search: ReactNode;
  /** How many of the folded filters are in use. */
  activeCount: number;
  alwaysFolds?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className={cn('grid gap-4 sm:grid-cols-2', className)}>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">{search}</div>
        <Button
          variant="outline"
          className={cn(!alwaysFolds && 'sm:hidden')}
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={() => setIsOpen(!isOpen)}
        >
          <ListFilter className="h-4 w-4" aria-hidden="true" />
          {activeCount > 0
            ? t('common.filtersActive', { count: activeCount })
            : t('common.filters')}
        </Button>
      </div>
      <div
        id={id}
        className={cn(
          'gap-4',
          isOpen ? 'grid sm:contents' : 'hidden',
          !alwaysFolds && 'sm:contents',
        )}
      >
        {children}
      </div>
    </div>
  );
}
