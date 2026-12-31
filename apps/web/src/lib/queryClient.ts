import { QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './apiError';

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      // Kept while the server cannot be reached, but not once it says that this was deleted or is
      // no longer for this person. The page then shows that instead.
      onError: (error, query) => {
        if (error instanceof ApiError && [403, 404].includes(error.status)) {
          query.setState({ data: undefined });
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failureCount, error) => {
          if (error instanceof ApiError && [400, 401, 403, 404, 409].includes(error.status)) {
            return false;
          }
          return failureCount < 1;
        },
      },
    },
  });
}

export const queryClient = createAppQueryClient();
