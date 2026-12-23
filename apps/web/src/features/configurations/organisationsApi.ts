import type {
  NationalOrganisationDto,
  NationalOrganisationListDto,
  SaveNationalOrganisationInput,
  UpdateOrganisationValuesInput,
} from '@ga-app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiFetch, apiPost, apiPut } from '@/lib/api';
import { ORGANISATIONS_KEY } from '@/lib/nationalOrganisations';

const BASE = '/national-organisations';

function useOrganisationMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation<TResult, Error, TInput>({
    mutationFn,
    // Also after a refusal, because then somebody else may have changed the list.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ORGANISATIONS_KEY }),
  });
}

export const useSaveOrganisation = (id: string | null) =>
  useOrganisationMutation((input: SaveNationalOrganisationInput) =>
    id
      ? apiPut<NationalOrganisationDto>(`${BASE}/${id}`, input)
      : apiPost<NationalOrganisationDto>(BASE, input),
  );

export const useUpdateOrganisationValues = () =>
  useOrganisationMutation((input: UpdateOrganisationValuesInput) =>
    apiPut<NationalOrganisationListDto>(`${BASE}/values`, input),
  );

export const useDeleteOrganisation = () =>
  useOrganisationMutation((id: string) => apiDelete<void>(`${BASE}/${id}`));

export const useImportOrganisations = () =>
  useOrganisationMutation((file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiFetch<NationalOrganisationListDto>(`${BASE}/import`, { method: 'POST', body: form });
  });
