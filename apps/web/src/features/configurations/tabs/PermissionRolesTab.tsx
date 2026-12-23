import {
  PERMISSIONS,
  type Permission,
  type PermissionRoleDto,
  type SavePermissionRoleInput,
  USER_ROLES,
  type UserRole,
} from '@ga-app/shared';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import {
  useConfigUsers,
  useDeletePermissionRole,
  usePermissionRoles,
  useSavePermissionRole,
} from '../api';
import { ChipListEditor } from '../ChipListEditor';

/** "voting.run" belongs to the group "voting"; single subjects are listed together at the end. */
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
  const errorMessage = useErrorMessage();
  const roles = usePermissionRoles();
  const deleteRole = useDeletePermissionRole();
  const [editing, setEditing] = useState<{ id: string | null; role: SavePermissionRoleInput }>();
  const [deleting, setDeleting] = useState<PermissionRoleDto | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <p className="max-w-2xl text-sm text-muted-foreground">
          {t('configurations.roles.description')}
        </p>
        <Button className="shrink-0" onClick={() => setEditing({ id: null, role: EMPTY })}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('configurations.roles.add')}
        </Button>
      </div>

      {roles.isLoading && <Skeleton className="h-64 w-full" />}
      {roles.error && <Alert variant="error">{errorMessage(roles.error)}</Alert>}
      <ul className="grid gap-4 lg:grid-cols-2">
        {roles.data?.roles.map((role) => (
          <li key={role.id}>
            <Card className="flex h-full flex-col gap-3 p-5">
              <div className="flex items-start justify-between gap-2">
                <h2 className="min-w-0 pt-2 font-semibold break-words">{role.name}</h2>
                <div className="flex shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`${t('common.edit')}: ${role.name}`}
                    onClick={() => setEditing({ id: role.id, role: toInput(role) })}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`${t('common.delete')}: ${role.name}`}
                    onClick={() => setDeleting(role)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
              {role.description && (
                <p className="text-sm text-muted-foreground">{role.description}</p>
              )}
              <ul className="flex flex-wrap gap-1.5">
                {role.permissions.map((permission) => (
                  <li key={permission}>
                    <Badge variant="outline">{t(`permissions.${permission}.label`)}</Badge>
                  </li>
                ))}
              </ul>
              <Holders role={role} />
            </Card>
          </li>
        ))}
      </ul>

      {editing && (
        <RoleDialog id={editing.id} initial={editing.role} onClose={() => setEditing(undefined)} />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t('configurations.roles.deleteTitle', { name: deleting?.name })}
        description={t('configurations.roles.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onConfirm={async () => {
          if (deleting) await deleteRole.mutateAsync(deleting.id);
          notify(t('configurations.roles.deleted'), 'success');
        }}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

function Holders({ role }: { role: PermissionRoleDto }) {
  const { t } = useTranslation();
  const holders = [
    ...role.esnRoles.map((name) => t(`roles.${name}`)),
    ...role.members.map((member) => member.name),
  ];
  return (
    <p className="mt-auto text-sm break-words">
      {holders.length === 0
        ? t('configurations.roles.nobody')
        : t('configurations.roles.holders', { names: holders.join(', ') })}
    </p>
  );
}

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((other) => other !== item) : [...list, item];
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
  const errorMessage = useErrorMessage();
  const saveRole = useSavePermissionRole(id);
  const users = useConfigUsers('');
  const [role, setRole] = useState(initial);
  const change = (patch: Partial<SavePermissionRoleInput>) =>
    setRole((prev) => ({ ...prev, ...patch }));

  const save = (event: FormEvent) => {
    event.preventDefault();
    saveRole.mutate(role, {
      onSuccess: () => {
        notify(t('configurations.roles.saved'), 'success');
        onClose();
      },
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>
          {t(id ? 'configurations.roles.editTitle' : 'configurations.roles.add')}
        </DialogTitle>
        <form className="mt-4 space-y-5" onSubmit={save}>
          <Field id="role-name" label={t('configurations.roles.name')}>
            <Input
              id="role-name"
              value={role.name}
              onChange={(event) => change({ name: event.target.value })}
              required
              maxLength={80}
            />
          </Field>
          <Field id="role-description" label={t('configurations.roles.descriptionLabel')}>
            <Textarea
              id="role-description"
              className="min-h-20"
              value={role.description}
              onChange={(event) => change({ description: event.target.value })}
              maxLength={500}
            />
          </Field>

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

          <ChipListEditor
            label={t('configurations.roles.members')}
            placeholder={t('configurations.access.addUserPlaceholder')}
            items={role.members}
            onChange={(members) => change({ members })}
            suggestions={users.data?.users ?? []}
            normalizeLowercase
          />
          <details className="rounded-lg border border-border px-4 py-2">
            <summary className="flex min-h-9 cursor-pointer items-center text-sm font-medium">
              {t('configurations.roles.automatic', { count: role.esnRoles.length })}
            </summary>
            <fieldset>
              <legend className="py-2 text-xs text-muted-foreground">
                {t('configurations.roles.automaticHint')}
              </legend>
              {USER_ROLES.map((name: UserRole) => (
                <CheckRow
                  key={name}
                  label={t(`roles.${name}`)}
                  checked={role.esnRoles.includes(name)}
                  onChange={() => change({ esnRoles: toggle(role.esnRoles, name) })}
                />
              ))}
            </fieldset>
          </details>

          {saveRole.error && <Alert variant="error">{errorMessage(saveRole.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              // Only the ready-made roles that are there for a badge make sense without permissions.
              disabled={(!initial.name && role.permissions.length === 0) || saveRole.isPending}
            >
              {t('configurations.roles.save')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CheckRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm">
      <input
        type="checkbox"
        className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
        checked={checked}
        onChange={onChange}
      />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}
