import {
  AUTOMATIC_BADGE_IDS,
  AUTOMATIC_BADGES,
  type AutomaticBadgeId,
  type BadgeDto,
  hasAdjustableGoal,
  TEAM_BADGE_IDS,
} from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeImage } from '@/components/badges/BadgeImage';
import { Badge } from '@/components/ui/badge';
import { EditButton } from '@/components/ui/edit-button';
import { TextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { Label } from '@/components/ui/label';
import { Cell, RowActions, Rows, RowTitle } from '@/components/ui/rows';
import { Switch } from '@/components/ui/switch';
import { useSetBadgeRule } from '../queries';

interface AutomaticBadge extends BadgeDto {
  id: AutomaticBadgeId;
  automatic: NonNullable<BadgeDto['automatic']>;
}

export function AutomaticBadgesCard({ badges }: { badges: readonly BadgeDto[] }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<AutomaticBadge | null>(null);
  const automatic = AUTOMATIC_BADGE_IDS.flatMap((id): AutomaticBadge[] => {
    const badge = badges.find((entry) => entry.id === id);
    return badge?.automatic ? [{ ...badge, id, automatic: badge.automatic }] : [];
  });

  return (
    <section aria-labelledby="automatic-badges" className="space-y-4">
      <div className="space-y-1">
        <h2 id="automatic-badges" className="text-lg font-semibold">
          {t('configurations.badges.automaticTitle')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t('configurations.badges.automaticDescription')}
        </p>
      </div>
      <RuleList
        badges={automatic.filter(({ id }) => !TEAM_BADGE_IDS.includes(id))}
        onEdit={setEditing}
      />
      <div className="space-y-1">
        <h3 className="font-semibold">{t('configurations.badges.teamsTitle')}</h3>
        <p className="text-sm text-muted-foreground">
          {t('configurations.badges.teamsDescription')}
        </p>
      </div>
      <RuleList
        badges={automatic.filter(({ id }) => TEAM_BADGE_IDS.includes(id))}
        onEdit={setEditing}
      />
      {editing && <RuleDialog badge={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function RuleList({
  badges,
  onEdit,
}: {
  badges: readonly AutomaticBadge[];
  onEdit: (badge: AutomaticBadge) => void;
}) {
  const { t } = useTranslation();
  return (
    <Rows
      items={badges}
      names={[t('columns.badge'), t('columns.rule'), t('columns.status'), '']}
      columns="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_5rem_3rem]"
    >
      {(badge) => (
        <>
          <RowTitle
            headingLevel={3}
            leading={<BadgeImage url={badge.imageUrl} className="size-9 shrink-0" />}
          >
            {badge.name}
          </RowTitle>
          <Cell>{t(`badges.rules.${badge.id}`, { count: badge.automatic.goal })}</Cell>
          <div>
            <Badge variant={badge.automatic.isOn ? 'success' : 'secondary'}>
              {t(badge.automatic.isOn ? 'common.on' : 'configurations.badges.off')}
            </Badge>
          </div>
          <RowActions>
            <EditButton name={badge.name} onClick={() => onEdit(badge)} />
          </RowActions>
        </>
      )}
    </Rows>
  );
}

function RuleDialog({ badge, onClose }: { badge: AutomaticBadge; onClose: () => void }) {
  const { t } = useTranslation();
  const defaultGoal = AUTOMATIC_BADGES[badge.id].goal;
  const [isOn, setIsOn] = useState(badge.automatic.isOn);
  const [goal, setGoal] = useState(String(badge.automatic.goal));
  const save = useSetBadgeRule(badge.id);

  // Leaving the default alone means that a better default in a later version arrives here too.
  const submit = () =>
    save.mutateAsync({ isOn, goal: Number(goal) === defaultGoal ? null : Number(goal) });

  return (
    <FormDialog
      title={badge.name}
      submitLabel={t('common.save')}
      onSubmit={submit}
      onClose={onClose}
    >
      <p className="text-sm text-muted-foreground">
        {t(`badges.rules.${badge.id}`, { count: Number(goal) || defaultGoal })}
      </p>
      <div className="flex min-h-11 items-center gap-3">
        <Switch id="badge-automatic" checked={isOn} onCheckedChange={setIsOn} />
        <Label htmlFor="badge-automatic">{t('configurations.badges.isOn')}</Label>
      </div>
      {hasAdjustableGoal(badge.id) && (
        <TextField
          id="badge-goal"
          label={t('configurations.badges.goal')}
          hint={t('configurations.badges.goalHint', { count: defaultGoal })}
          type="number"
          inputMode="numeric"
          min={1}
          max={1000}
          required
          value={goal}
          onChange={setGoal}
        />
      )}
    </FormDialog>
  );
}
