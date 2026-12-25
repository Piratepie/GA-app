import type {
  AdminConfiguration,
  CategoryDto,
  CreateCategoryInput,
  CreateGaEventInput,
  EmailTemplateDto,
  EmailTemplatePreview,
  GaEventDto,
  PermissionRoleDto,
  SavePermissionRoleInput,
  UpdateCategoryInput,
  UpdateConfigurationInput,
  UpdateEmailTemplateInput,
  UpdateGaEventInput,
  UserListItem,
} from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

export function toUpdateConfigurationPayload(
  config: AdminConfiguration,
  patch: Partial<UpdateConfigurationInput>,
): UpdateConfigurationInput {
  return {
    appTitle: config.appTitle,
    appSubtitle: config.appSubtitle,
    supportEmail: config.supportEmail,
    appLogoMediaId: config.appLogoMediaId,
    appLogoDarkMediaId: config.appLogoDarkMediaId,
    timezone: config.timezone,
    usersOriginDisplay: config.usersOriginDisplay,
    hideQATopics: config.hideQATopics,
    hideOpportunities: config.hideOpportunities,
    hideVoting: config.hideVoting,
    hideAgenda: config.hideAgenda,
    hideProposals: config.hideProposals,
    hideBadges: config.hideBadges,
    hidePush: config.hidePush,
    enabledLanguages: config.enabledLanguages,
    defaultLanguage: config.defaultLanguage,
    votingEntityLabel: config.votingEntityLabel,
    privacyPolicyUrl: config.privacyPolicyUrl,
    legalEntityName: config.legalEntityName,
    administrators: config.administrators,
    dashboardManagers: config.dashboardManagers,
    opportunitiesManagers: config.opportunitiesManagers,
    bannedUsers: config.bannedUsers,
    allowedCountries: config.allowedCountries,
    allowedSections: config.allowedSections,
    openLoginConfirmed: config.openLoginConfirmed,
    gaCtAreAdministrators: config.gaCtAreAdministrators,
    roleMapping: config.roleMapping,
    votingRules: config.votingRules,
    gaRules: config.gaRules,
    personalDataRetentionMonths: config.personalDataRetentionMonths,
    voterAddressMonths: config.voterAddressMonths,
    statisticsSmallestGroup: config.statisticsSmallestGroup,
    unusedAccountMonths: config.unusedAccountMonths,
    activityLogMonths: config.activityLogMonths,
    ...patch,
  };
}

export function useAdminConfig() {
  return useQuery<AdminConfiguration, Error>({
    queryKey: ['configurations', 'admin'],
    queryFn: () => apiGet<AdminConfiguration>('/configurations'),
  });
}

export function useUpdateConfig() {
  const queryClient = useQueryClient();
  return useMutation<AdminConfiguration, Error, UpdateConfigurationInput>({
    mutationFn: (payload) => apiPut<AdminConfiguration>('/configurations', payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(['configurations', 'admin'], updated);
      void queryClient.invalidateQueries({ queryKey: ['configurations', 'public'] });
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}

export function usePostponeDeletion() {
  const queryClient = useQueryClient();
  return useMutation<AdminConfiguration, Error, void>({
    mutationFn: () => apiPost<AdminConfiguration>('/configurations/postpone-deletion'),
    onSuccess: (updated) => queryClient.setQueryData(['configurations', 'admin'], updated),
  });
}

export function useConfigUsers(search = '') {
  return useQuery<{ users: UserListItem[] }, Error>({
    queryKey: ['configurations', 'users', search],
    queryFn: () =>
      apiGet<{ users: UserListItem[] }>(
        `/configurations/users${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''}`,
      ),
  });
}

export function useEmailTemplates(locale = 'en') {
  return useQuery<{ templates: EmailTemplateDto[] }, Error>({
    queryKey: ['configurations', 'email-templates', locale],
    queryFn: () =>
      apiGet<{ templates: EmailTemplateDto[] }>(
        `/configurations/email-templates?locale=${encodeURIComponent(locale)}`,
      ),
  });
}

export function useUpdateEmailTemplate() {
  const queryClient = useQueryClient();
  return useMutation<
    EmailTemplateDto,
    Error,
    { key: string; locale: string; input: UpdateEmailTemplateInput }
  >({
    mutationFn: ({ key, locale, input }) =>
      apiPut<EmailTemplateDto>(`/configurations/email-templates/${key}/${locale}`, input),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({
        queryKey: ['configurations', 'email-templates', vars.locale],
      });
    },
  });
}

export function useResetEmailTemplate() {
  const queryClient = useQueryClient();
  return useMutation<EmailTemplateDto, Error, { key: string; locale: string }>({
    mutationFn: ({ key, locale }) =>
      apiPost<EmailTemplateDto>(`/configurations/email-templates/${key}/${locale}/reset`),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({
        queryKey: ['configurations', 'email-templates', vars.locale],
      });
    },
  });
}

export function useTestEmailTemplate() {
  return useMutation<
    { sentTo: string; messageId: string },
    Error,
    { key: string; locale: string; recipientEmail?: string }
  >({
    mutationFn: ({ key, locale, recipientEmail }) =>
      apiPost<{ sentTo: string; messageId: string }>(
        `/configurations/email-templates/${key}/${locale}/test`,
        recipientEmail ? { recipientEmail } : {},
      ),
  });
}

export function usePreviewEmailTemplate() {
  return useMutation<EmailTemplatePreview, Error, { key: string; locale: string }>({
    mutationFn: ({ key, locale }) =>
      apiGet<EmailTemplatePreview>(`/configurations/email-templates/${key}/${locale}/preview`),
  });
}

export function useCategories(includeArchived: boolean) {
  return useQuery<{ categories: CategoryDto[] }, Error>({
    queryKey: ['categories', includeArchived ? 'all' : 'active'],
    queryFn: () =>
      apiGet<{ categories: CategoryDto[] }>(
        includeArchived ? '/categories?all=true' : '/categories',
      ),
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation<CategoryDto, Error, CreateCategoryInput>({
    mutationFn: (input) => apiPost<CategoryDto>('/categories', input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  return useMutation<CategoryDto, Error, { id: string; input: UpdateCategoryInput }>({
    mutationFn: ({ id, input }) => apiPut<CategoryDto>(`/categories/${id}`, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });
}

export function useArchiveCategory() {
  const queryClient = useQueryClient();
  return useMutation<CategoryDto, Error, string>({
    mutationFn: (id) => apiPost<CategoryDto>(`/categories/${id}/archive`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });
}

export function useUnarchiveCategory() {
  const queryClient = useQueryClient();
  return useMutation<CategoryDto, Error, string>({
    mutationFn: (id) => apiPost<CategoryDto>(`/categories/${id}/unarchive`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (id) => apiDelete<void>(`/categories/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });
}

export function useEvents(includeArchived: boolean) {
  return useQuery<{ events: GaEventDto[] }, Error>({
    queryKey: ['events', includeArchived ? 'all' : 'active'],
    queryFn: () =>
      apiGet<{ events: GaEventDto[] }>(includeArchived ? '/events?all=true' : '/events'),
  });
}

export function useCreateEvent() {
  const queryClient = useQueryClient();
  return useMutation<GaEventDto, Error, CreateGaEventInput>({
    mutationFn: (input) => apiPost<GaEventDto>('/events', input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

export function useUpdateEvent() {
  const queryClient = useQueryClient();
  return useMutation<GaEventDto, Error, { id: string; input: UpdateGaEventInput }>({
    mutationFn: ({ id, input }) => apiPut<GaEventDto>(`/events/${id}`, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

export function useArchiveEvent() {
  const queryClient = useQueryClient();
  return useMutation<GaEventDto, Error, string>({
    mutationFn: (id) => apiPost<GaEventDto>(`/events/${id}/archive`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

export function useUnarchiveEvent() {
  const queryClient = useQueryClient();
  return useMutation<GaEventDto, Error, string>({
    mutationFn: (id) => apiPost<GaEventDto>(`/events/${id}/unarchive`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

export function useDeleteEvent() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (id) => apiDelete<void>(`/events/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

const ROLES_KEY = ['permission-roles'];

export function usePermissionRoles() {
  return useQuery<{ roles: PermissionRoleDto[] }, Error>({
    queryKey: [...ROLES_KEY, 'all'],
    queryFn: () => apiGet<{ roles: PermissionRoleDto[] }>('/permission-roles'),
  });
}

export function useSavePermissionRole(id: string | null) {
  const queryClient = useQueryClient();
  return useMutation<PermissionRoleDto, Error, SavePermissionRoleInput>({
    mutationFn: (role) =>
      id
        ? apiPut<PermissionRoleDto>(`/permission-roles/${id}`, role)
        : apiPost<PermissionRoleDto>('/permission-roles', role),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ROLES_KEY }),
  });
}

export function useDeletePermissionRole() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (id) => apiDelete<void>(`/permission-roles/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ROLES_KEY }),
  });
}
