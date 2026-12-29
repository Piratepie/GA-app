import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';

/** Something that changes data, after which everything below `queryKeys` is fetched again. */
export function useChange<TInput, TOutput>(
  queryKeys: readonly QueryKey[],
  mutationFn: (input: TInput) => Promise<TOutput>,
  /** When a refusal probably means that somebody else was first, so that the screen is outdated. */
  { alsoAfterRefusal = false } = {},
) {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all(queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  return useMutation<TOutput, Error, TInput>({
    mutationFn,
    ...(alsoAfterRefusal ? { onSettled: refresh } : { onSuccess: refresh }),
  });
}

export const AFTER_REFUSAL_TOO = { alsoAfterRefusal: true } as const;
