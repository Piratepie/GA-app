import type {
  AdminConfiguration,
  BadgeRuleInput,
  CreateCategoryInput,
  CreateGaEventInput,
  SaveBadgeInput,
  SaveNationalOrganisationInput,
  SavePermissionRoleInput,
  SaveRegionInput,
  UpdateEmailTemplateInput,
} from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORGANISATIONS_KEY } from '@/lib/nationalOrganisations';
import { AFTER_REFUSAL_TOO, useChange } from '@/lib/useChange';
import {
  badgesGateway,
  categoriesGateway,
  type EmailId,
  emailsGateway,
  eventsGateway,
  membersGateway,
  organisationsGateway,
  regionsGateway,
  rolesGateway,
  settingsGateway,
} from './gateway';

// --- The settings themselves -------------------------------------------------------------------

const ADMIN = ['configurations', 'admin'];

export const useAdminConfig = () => useQuery({ queryKey: ADMIN, queryFn: settingsGateway.get });

/** Send only what somebody changed: the rest may have been changed by another administrator. */
export function useUpdateConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: settingsGateway.update,
    onSuccess: (updated) => {
      queryClient.setQueryData(ADMIN, updated);
      void queryClient.invalidateQueries({ queryKey: ['configurations', 'public'] });
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}

export function usePostponeDeletion() {
  const queryClient = useQueryClient();
  return useMutation<AdminConfiguration, Error, void>({
    mutationFn: () => settingsGateway.postponeDeletion(),
    onSuccess: (updated) => queryClient.setQueryData(ADMIN, updated),
  });
}

export function useConfigUsers(search = '') {
  return useQuery({
    queryKey: ['configurations', 'users', search],
    queryFn: () => membersGateway.search(search),
  });
}

/** Their name can be on any screen, so everything is fetched again. */
export const useDeleteMember = () => useChange([[]], membersGateway.delete);

// --- E-mails -----------------------------------------------------------------------------------

const EMAILS = ['configurations', 'email-templates'];

export function useEmailTemplates(locale = 'en') {
  return useQuery({ queryKey: [...EMAILS, locale], queryFn: () => emailsGateway.list(locale) });
}

export const useUpdateEmailTemplate = (id: EmailId) =>
  useChange([[...EMAILS, id.locale]], (input: UpdateEmailTemplateInput) =>
    emailsGateway.update(id, input),
  );

export const useResetEmailTemplate = (id: EmailId) =>
  useChange([[...EMAILS, id.locale]], () => emailsGateway.reset(id));

export const useTestEmailTemplate = (id: EmailId) =>
  useMutation({ mutationFn: (recipient: string) => emailsGateway.sendTest(id, recipient) });

export function useEmailTemplatePreview(id: EmailId) {
  return useQuery({
    queryKey: [...EMAILS, id.locale, id.key, 'preview'],
    queryFn: () => emailsGateway.preview(id),
  });
}

// --- Categories and events ---------------------------------------------------------------------

const listKey = (name: string, includeArchived: boolean) => [
  name,
  includeArchived ? 'all' : 'active',
];

const CATEGORIES = ['categories'];

export function useCategories(includeArchived: boolean) {
  return useQuery({
    queryKey: listKey('categories', includeArchived),
    queryFn: () => categoriesGateway.list(includeArchived),
  });
}

export const useSaveCategory = (id: string | null) =>
  useChange([CATEGORIES], (input: CreateCategoryInput) => categoriesGateway.save(id, input));
export const useArchiveCategory = () => useChange([CATEGORIES], categoriesGateway.setArchived);
export const useDeleteCategory = () => useChange([CATEGORIES], categoriesGateway.delete);

const EVENTS = ['events'];

export function useEvents(includeArchived: boolean) {
  return useQuery({
    queryKey: listKey('events', includeArchived),
    queryFn: () => eventsGateway.list(includeArchived),
  });
}

export const useSaveEvent = (id: string | null) =>
  useChange([EVENTS], (input: CreateGaEventInput) => eventsGateway.save(id, input));
export const useArchiveEvent = () => useChange([EVENTS], eventsGateway.setArchived);
export const useDeleteEvent = () => useChange([EVENTS], eventsGateway.delete);

// --- Roles, regions and organisations ----------------------------------------------------------

const ROLES = ['permission-roles'];

export const usePermissionRoles = () =>
  useQuery({ queryKey: [...ROLES, 'all'], queryFn: rolesGateway.list });
export const useSavePermissionRole = (id: string | null) =>
  useChange([ROLES], (input: SavePermissionRoleInput) => rolesGateway.save(id, input));
export const useDeletePermissionRole = () => useChange([ROLES], rolesGateway.delete);

const REGIONS = ['regions'];

export const useRegions = () => useQuery({ queryKey: REGIONS, queryFn: regionsGateway.list });
export const useSaveRegion = (id: string | null) =>
  useChange(
    [REGIONS],
    (input: SaveRegionInput) => regionsGateway.save(id, input),
    AFTER_REFUSAL_TOO,
  );
export const useDeleteRegion = () => useChange([REGIONS], regionsGateway.delete, AFTER_REFUSAL_TOO);

function useOrganisationChange<TInput, TOutput>(change: (input: TInput) => Promise<TOutput>) {
  return useChange([ORGANISATIONS_KEY], change, AFTER_REFUSAL_TOO);
}

export const useSaveOrganisation = (id: string | null) =>
  useOrganisationChange((input: SaveNationalOrganisationInput) =>
    organisationsGateway.save(id, input),
  );
export const useUpdateOrganisationValues = () =>
  useOrganisationChange(organisationsGateway.updateValues);
export const useDeleteOrganisation = () => useOrganisationChange(organisationsGateway.delete);
export const useImportOrganisations = () => useOrganisationChange(organisationsGateway.import);

// --- Badges ------------------------------------------------------------------------------------

const BADGES = ['badges'];

export const useBadges = () =>
  useQuery({ queryKey: [...BADGES, 'all'], queryFn: badgesGateway.list });
export const useSaveBadge = (id: string | null) =>
  useChange([BADGES], (input: SaveBadgeInput) => badgesGateway.save(id, input));
export const useDeleteBadge = () => useChange([BADGES], badgesGateway.delete);
export const useSetBadgeRule = (id: string) =>
  useChange([BADGES], (input: BadgeRuleInput) => badgesGateway.setRule(id, input));

export function useBadgesOf(userId: string) {
  return useQuery({
    queryKey: [...BADGES, 'user', userId],
    queryFn: () => badgesGateway.listOf(userId),
  });
}
export const useAwardBadge = (userId: string) =>
  useChange([BADGES], (badgeId: string) => badgesGateway.award(userId, badgeId));
export const useRevokeBadge = (userId: string) =>
  useChange([BADGES], (badgeId: string) => badgesGateway.revoke(userId, badgeId));
