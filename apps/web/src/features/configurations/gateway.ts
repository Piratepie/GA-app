import type {
  AdminConfiguration,
  BadgeDto,
  BadgeRuleInput,
  CategoryDto,
  CreateCategoryInput,
  CreateGaEventInput,
  EmailTemplateDto,
  EmailTemplatePreview,
  GaEventDto,
  NationalOrganisationDto,
  NationalOrganisationListDto,
  PermissionRoleDto,
  RegionDto,
  RegionListDto,
  SaveBadgeInput,
  SaveNationalOrganisationInput,
  SavePermissionRoleInput,
  SaveRegionInput,
  UpdateConfigurationInput,
  UpdateEmailTemplateInput,
  UpdateOrganisationValuesInput,
  UserBadgeDto,
  UserListItem,
} from '@ga-app/shared';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, apiUploadFile, withQuery } from '@/lib/api';

/** Adds something, or changes the one with the given id. */
const save = <T>(path: string, id: string | null, input: object) =>
  id ? apiPut<T>(`${path}/${id}`, input) : apiPost<T>(path, input);

/** Categories and events work the same: they can be put away, and come back. */
const archivable = <TDto, TInput extends object>(path: string) => ({
  save: (id: string | null, input: TInput) => save<TDto>(path, id, input),
  setArchived: ({ id, isArchived }: { id: string; isArchived: boolean }) =>
    apiPost<TDto>(`${path}/${id}/${isArchived ? 'archive' : 'unarchive'}`),
  delete: (id: string) => apiDelete(`${path}/${id}`),
});

const withArchived = (path: string, isIncluded: boolean) =>
  withQuery(path, { all: isIncluded ? 'true' : null });

export const settingsGateway = {
  get: () => apiGet<AdminConfiguration>('/configurations'),
  update: (changes: UpdateConfigurationInput) =>
    apiPatch<AdminConfiguration>('/configurations', changes),
  postponeDeletion: () => apiPost<AdminConfiguration>('/configurations/postpone-deletion'),
};

export const membersGateway = {
  search: (text: string) =>
    apiGet<{ users: UserListItem[] }>(withQuery('/configurations/users', { q: text.trim() })),
  delete: (id: string) => apiDelete(`/users/${encodeURIComponent(id)}`),
};

/** One e-mail in one language. */
export type EmailId = Pick<EmailTemplateDto, 'key' | 'locale'>;

const EMAILS = '/configurations/email-templates';
const email = ({ key, locale }: EmailId) => `${EMAILS}/${key}/${locale}`;

export const emailsGateway = {
  list: (locale: string) =>
    apiGet<{ templates: EmailTemplateDto[] }>(withQuery(EMAILS, { locale })),
  update: (id: EmailId, input: UpdateEmailTemplateInput) =>
    apiPut<EmailTemplateDto>(email(id), input),
  reset: (id: EmailId) => apiPost<EmailTemplateDto>(`${email(id)}/reset`),
  sendTest: (id: EmailId, recipientEmail?: string) =>
    apiPost<{ sentTo: string; messageId: string }>(
      `${email(id)}/test`,
      recipientEmail ? { recipientEmail } : {},
    ),
  preview: (id: EmailId) => apiGet<EmailTemplatePreview>(`${email(id)}/preview`),
};

export const categoriesGateway = {
  ...archivable<CategoryDto, CreateCategoryInput>('/categories'),
  list: (includeArchived: boolean) =>
    apiGet<{ categories: CategoryDto[] }>(withArchived('/categories', includeArchived)),
};

export const eventsGateway = {
  ...archivable<GaEventDto, CreateGaEventInput>('/events'),
  list: (includeArchived: boolean) =>
    apiGet<{ events: GaEventDto[] }>(withArchived('/events', includeArchived)),
};

const ROLES = '/permission-roles';

export const rolesGateway = {
  list: () => apiGet<{ roles: PermissionRoleDto[] }>(ROLES),
  save: (id: string | null, input: SavePermissionRoleInput) =>
    save<PermissionRoleDto>(ROLES, id, input),
  delete: (id: string) => apiDelete(`${ROLES}/${id}`),
};

const REGIONS = '/regions';

export const regionsGateway = {
  list: () => apiGet<RegionListDto>(REGIONS),
  save: (id: string | null, input: SaveRegionInput) => save<RegionDto>(REGIONS, id, input),
  delete: (id: string) => apiDelete(`${REGIONS}/${id}`),
};

const ORGANISATIONS = '/national-organisations';

export const organisationsGateway = {
  save: (id: string | null, input: SaveNationalOrganisationInput) =>
    save<NationalOrganisationDto>(ORGANISATIONS, id, input),
  updateValues: (input: UpdateOrganisationValuesInput) =>
    apiPut<NationalOrganisationListDto>(`${ORGANISATIONS}/values`, input),
  delete: (id: string) => apiDelete(`${ORGANISATIONS}/${id}`),
  import: (file: File) =>
    apiUploadFile<NationalOrganisationListDto>(`${ORGANISATIONS}/import`, file),
};

const BADGES = '/badges';
const badgesOf = (userId: string) => `/users/${encodeURIComponent(userId)}/badges`;

export const badgesGateway = {
  list: () => apiGet<{ badges: BadgeDto[] }>(BADGES),
  save: (id: string | null, input: SaveBadgeInput) => save<BadgeDto>(BADGES, id, input),
  delete: (id: string) => apiDelete(`${BADGES}/${id}`),
  setRule: (id: string, input: BadgeRuleInput) => apiPut<BadgeDto>(`${BADGES}/${id}/rule`, input),
  listOf: (userId: string) => apiGet<{ badges: UserBadgeDto[] }>(badgesOf(userId)),
  award: (userId: string, badgeId: string) =>
    apiPost<UserBadgeDto>(`${badgesOf(userId)}/${badgeId}`),
  revoke: (userId: string, badgeId: string) => apiDelete(`${badgesOf(userId)}/${badgeId}`),
};
