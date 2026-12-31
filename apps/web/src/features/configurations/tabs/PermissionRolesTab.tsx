import {
  PERMISSIONS,
  type Permission,
  type PermissionRoleDto,
  type SavePermissionRoleInput,
  USER_ROLES,
  type UserRole,
} from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { EditButton } from '@/components/ui/edit-button';
import { LongTextField, TextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { FormTabs } from '@/components/ui/form-tabs';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Cell, RowActions, Rows, RowTitle } from '@/components/ui/rows';
import { useToast } from '@/components/ui/toast';
import { useDraft } from '@/lib/useDraft';
import { CheckRow, toggle } from '../CheckRow';
import { ChipListEditor } from '../ChipListEditor';
import {
  useConfigUsers,
  useDeletePermissionRole,
  usePermissionRoles,
  useSavePermissionRole,
} from '../queries';
import { SettingDelete } from '../SettingRows';

/** "voting.manage" belongs to the group "voting"; single subjects are listed together at the end. */
const AREAS = ['topics', 'voting', 'other'] as const;
const areaOf = (permission: Permission) =>
  AREAS.find((area) => permission.startsWith(`${area}.`)) ?? 'other';

const EMPTY: SavePermissionRoleInput = {
  name: '',
  description: '',
  permissions: [],
  esnRoles: [],
  members: [],
};

const toInput = (role: PermissionRoleDto): SavePermissionRoleInput => ({
  name: role.name,
  description: role.description,
  permissions: role.permissions,
  esnRoles: role.esnRoles,
  members: role.members.map((member) => member.id),
});

/** Roles that administrators put together themselves out of single permissions. */
export function PermissionRolesTab() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const roles = usePermissionRoles();
  const deleteRole = useDeletePermissionRole();
  const [editing, setEditing] = useState<{ id: string | null; role: SavePermissionRoleInput }>();
  const [deleting, setDeleting] = useState<PermissionRoleDto | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button className="shrink-0" onClick={() => setEditing({ id: null, role: EMPTY })}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('configurations.roles.add')}
        </Button>
      </div>

      {!roles.data && <NotLoaded error={roles.error} className="h-64" />}
      <Rows
        items={roles.data?.roles ?? []}
        names={[t('columns.role'), t('columns.members'), t('columns.allowed'), '']}
        columns="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_8.5rem_6rem]"
      >
        {(role) => (
          <>
            <RowTitle>{role.name}</RowTitle>
            <Cell>
              <Holders role={role} />
            </Cell>
            <div className="relative">
              <DetailDialog
                title={role.name}
                label={t('configurations.roles.permissionCount', {
                  count: role.permissions.length,
                })}
                description={role.description || undefined}
                variant="link"
                className="px-0"
              >
                {role.permissions.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5">
                    {role.permissions.map((permission) => (
                      <li key={permission}>
                        <Badge variant="secondary">{t(`permissions.${permission}.label`)}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </DetailDialog>
            </div>
            <RowActions>
              <EditButton
                name={role.name}
                onClick={() => setEditing({ id: role.id, role: toInput(role) })}
              />
              <SettingDelete name={role.name} onClick={() => setDeleting(role)} />
            </RowActions>
          </>
        )}
      </Rows>

      {editing && (
        <RoleDialog id={editing.id} initial={editing.role} onClose={() => setEditing(undefined)} />
      )}
      {deleting && (
        <DeleteDialog
          title={t('configurations.roles.deleteTitle', { name: deleting.name })}
          description={t('configurations.roles.deleteText')}
          onDelete={async () => {
            await deleteRole.mutateAsync(deleting.id);
            notify(t('configurations.roles.deleted'), 'success');
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

/** Who has it: groups of ESN Accounts first, and then single people. */
function Holders({ role }: { role: PermissionRoleDto }) {
  const { t } = useTranslation();
  return (
    [
      ...role.esnRoles.map((name) => t(`roles.${name}`)),
      ...role.members.map((member) => member.name),
    ].join(', ') || t('configurations.roles.nobody')
  );
}

interface FieldsProps {
  role: SavePermissionRoleInput;
  change: (patch: Partial<SavePermissionRoleInput>) => void;
}

function RoleDialog({
  id,
  initial,
  onClose,
}: {
  id: string | null;
  initial: SavePermissionRoleInput;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const saveRole = useSavePermissionRole(id);
  const [role, change] = useDraft(initial);

  const save = async () => {
    await saveRole.mutateAsync(role);
    notify(t('configurations.roles.saved'), 'success');
  };

  return (
    <FormDialog
      title={t(id ? 'configurations.roles.editTitle' : 'configurations.roles.add')}
      submitLabel={t('configurations.roles.save')}
      disabled={!initial.name && role.permissions.length === 0}
      onSubmit={save}
      onClose={onClose}
    >
      <TextField
        id="role-name"
        label={t('configurations.roles.name')}
        value={role.name}
        onChange={(value) => change({ name: value })}
        required
        maxLength={80}
      />
      <FormTabs
        sections={[
          {
            id: 'permissions',
            label: t('configurations.roles.permissions'),
            content: <PermissionFields role={role} change={change} />,
          },
          {
            id: 'assignment',
            label: t('configurations.roles.assignment'),
            content: <AssignmentFields role={role} change={change} />,
          },
        ]}
      />
    </FormDialog>
  );
}

function PermissionFields({ role, change }: FieldsProps) {
  const { t } = useTranslation();
  return (
    <>
      <LongTextField
        id="role-description"
        label={t('configurations.roles.descriptionLabel')}
        className="min-h-20"
        value={role.description}
        onChange={(value) => change({ description: value })}
        maxLength={500}
      />
      {AREAS.map((area) => (
        <fieldset key={area} className="space-y-1">
          <legend className="text-sm font-semibold">
            {t(`configurations.roles.areas.${area}`)}
          </legend>
          {PERMISSIONS.filter((permission) => areaOf(permission) === area).map((permission) => (
            <CheckRow
              key={permission}
              label={t(`permissions.${permission}.label`)}
              hint={t(`permissions.${permission}.hint`)}
              checked={role.permissions.includes(permission)}
              onChange={() => change({ permissions: toggle(role.permissions, permission) })}
            />
          ))}
        </fieldset>
      ))}
    </>
  );
}

function AssignmentFields({ role, change }: FieldsProps) {
  const { t } = useTranslation();
  const users = useConfigUsers('');
  return (
    <>
      <ChipListEditor
        label={t('configurations.roles.members')}
        placeholder={t('configurations.access.addUserPlaceholder')}
        items={role.members}
        onChange={(members) => change({ members })}
        suggestions={users.data?.users ?? []}
        normalizeLowercase
      />
      <fieldset>
        <legend className="text-sm font-semibold">
          {t('configurations.roles.automatic', { count: role.esnRoles.length })}
        </legend>
        <p className="py-2 text-sm text-muted-foreground">
          {t('configurations.roles.automaticHint')}
        </p>
        {USER_ROLES.map((name: UserRole) => (
          <CheckRow
            key={name}
            label={t(`roles.${name}`)}
            checked={role.esnRoles.includes(name)}
            onChange={() => change({ esnRoles: toggle(role.esnRoles, name) })}
          />
        ))}
      </fieldset>
    </>
  );
}
