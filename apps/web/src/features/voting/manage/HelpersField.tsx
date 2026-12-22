import type { VotingRolesDto } from '@ga-app/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export interface Helper {
  /** Keeps a row in place while its name is typed. */
  key: number;
  userId: string;
  roleId: string;
}

/** People who get one role in this vote only, such as somebody at the door who checks people in. */
export function HelpersField({
  roles,
  helpers,
  onChange,
}: {
  roles: VotingRolesDto['roles'];
  helpers: Helper[];
  onChange: (helpers: Helper[]) => void;
}) {
  const { t } = useTranslation();
  const change = (index: number, patch: Partial<Helper>) =>
    onChange(helpers.map((helper, i) => (i === index ? { ...helper, ...patch } : helper)));

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{t('voting.form.helpers')}</legend>
      <p className="text-xs text-muted-foreground">{t('voting.form.helpersHint')}</p>
      {helpers.map((helper, index) => (
        <div key={helper.key} className="flex gap-2">
          <Input
            aria-label={t('voting.form.helperName', { number: index + 1 })}
            value={helper.userId}
            onChange={(event) => change(index, { userId: event.target.value })}
            autoCapitalize="none"
            spellCheck={false}
          />
          <Select
            aria-label={t('voting.form.helperRole', { number: index + 1 })}
            value={helper.roleId}
            onChange={(event) => change(index, { roleId: event.target.value })}
          >
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </Select>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('voting.form.removeHelper', { number: index + 1 })}
            onClick={() => onChange(helpers.filter((_, i) => i !== index))}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          onChange([
            ...helpers,
            { key: (helpers.at(-1)?.key ?? 0) + 1, userId: '', roleId: roles[0]?.id ?? '' },
          ])
        }
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('voting.form.addHelper')}
      </Button>
    </fieldset>
  );
}
