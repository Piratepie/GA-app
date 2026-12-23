import type { CategoryDto } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from './api';

/** Active categories, for filters and form selects. */
export function useCategoryOptions(): CategoryDto[] {
  const query = useQuery({
    queryKey: ['categories', 'active'],
    queryFn: () => apiGet<{ categories: CategoryDto[] }>('/categories'),
  });
  return query.data?.categories ?? [];
}
