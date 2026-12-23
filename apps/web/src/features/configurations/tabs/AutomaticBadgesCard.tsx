import {
  AUTOMATIC_BADGE_IDS,
  AUTOMATIC_BADGES,
  type AutomaticBadgeId,
  type BadgeDto,
  type BadgeRuleInput,
  hasAdjustableGoal,
  TEAM_BADGE_IDS,
} from '@ga-app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeImage } from '@/components/badges/BadgeImage';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { apiPut } from '@/lib/api';
import { useErrorMessage } from '@/lib/useErrorMessage';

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
    <Card>
      <CardHeader>
        <CardTitle>{t('configurations.badges.automaticTitle')}</CardTitle>
        <CardDescription>{t('configurations.badges.automaticDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        <RuleList
          badges={automatic.filter(({ id }) => !TEAM_BADGE_IDS.includes(id))}
          onEdit={setEditing}
        />
        <h3 className="mt-6 font-semibold">{t('configurations.badges.teamsTitle')}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('configurations.badges.teamsDescription')}
        </p>
        <RuleList
          badges={automatic.filter(({ id }) => TEAM_BADGE_IDS.includes(id))}
          onEdit={setEditing}
        />
      </CardContent>
      {editing && <RuleDialog badge={editing} onClose={() => setEditing(null)} />}
    </Card>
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
    <ul className="divide-y divide-border">
      {badges.map((badge) => (
        <li key={badge.id} className="flex items-center gap-3 py-3">
          <BadgeImage url={badge.imageUrl} className="h-12 w-12 shrink-0" />
          <div className="min-w-0 flex-1 text-sm break-words">
            <p className="font-semibold">
              {badge.name}{' '}
              {!badge.automatic.isOn && (
                <Badge variant="secondary">{t('configurations.badges.off')}</Badge>
              )}
            </p>
            <p className="text-muted-foreground">
              {t(`badges.rules.${badge.id}`, { count: badge.automatic.goal })}
            </p>
          </div>
          <Button
            size="icon"
            variant="outline"
            aria-label={t('dashboard.editItem', { name: badge.name })}
            onClick={() => onEdit(badge)}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  );
}

function RuleDialog({ badge, onClose }: { badge: AutomaticBadge; onClose: () => void }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const defaultGoal = AUTOMATIC_BADGES[badge.id].goal;
  const [isOn, setIsOn] = useState(badge.automatic.isOn);
  const [goal, setGoal] = useState(String(badge.automatic.goal));
  const save = useMutation({
    mutationFn: (input: BadgeRuleInput) => apiPut<BadgeDto>(`/badges/${badge.id}/rule`, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['badges'] });
      onClose();
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Leaving the default alone means that a better default in a later version arrives here too.
    save.mutate({ isOn, goal: Number(goal) === defaultGoal ? null : Number(goal) });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{badge.name}</DialogTitle>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <p className="text-sm text-muted-foreground">
            {t(`badges.rules.${badge.id}`, { count: Number(goal) || defaultGoal })}
          </p>
          <div className="flex min-h-11 items-center gap-3">
            <Switch id="badge-automatic" checked={isOn} onCheckedChange={setIsOn} />
            <Label htmlFor="badge-automatic">{t('configurations.badges.isOn')}</Label>
          </div>
          {hasAdjustableGoal(badge.id) && (
            <Field
              id="badge-goal"
              label={t('configurations.badges.goal')}
              hint={t('configurations.badges.goalHint', { count: defaultGoal })}
            >
              <Input
                id="badge-goal"
                type="number"
                inputMode="numeric"
                min={1}
                max={1000}
                required
                value={goal}
                onChange={(event) => setGoal(event.target.value)}
              />
            </Field>
          )}
          {save.error && <Alert variant="error">{errorMessage(save.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
