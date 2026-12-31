import type { BadgeDto, UserSummaryDto } from '@ga-app/shared';
import { Plus, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeImage } from '@/components/badges/BadgeImage';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { EditButton } from '@/components/ui/edit-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { LongTextField, TextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { FormTabs } from '@/components/ui/form-tabs';
import { ImageField } from '@/components/ui/image-field';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Cell, RowActions, Rows, RowTitle } from '@/components/ui/rows';
import { TabSet } from '@/components/ui/tabs';
import { useNotifyError } from '@/lib/useNotifyError';
import { MemberSearch } from '../MemberSearch';
import {
  useAwardBadge,
  useBadges,
  useBadgesOf,
  useDeleteBadge,
  useRevokeBadge,
  useSaveBadge,
} from '../queries';
import { SettingChoice } from '../SettingChoice';
import { SettingDelete } from '../SettingRows';
import { AutomaticBadgesCard } from './AutomaticBadgesCard';

export function BadgesTab() {
  const { t } = useTranslation();
  const [tab, setTab] = useState('award');
  const { data, error } = useBadges();
  if (!data) return <NotLoaded error={error} />;
  return (
    <TabSet
      value={tab}
      onValueChange={setTab}
      tabs={[
        {
          id: 'award',
          label: t('configurations.badges.award'),
          content: <AwardSection badges={data.badges} />,
          keepMounted: true,
        },
        {
          id: 'custom',
          label: t('configurations.badges.customTab'),
          content: <CustomBadgesSection badges={data.badges.filter((badge) => !badge.isBuiltIn)} />,
        },
        {
          id: 'automatic',
          label: t('configurations.badges.automaticTab'),
          content: <AutomaticBadgesCard badges={data.badges} />,
        },
      ]}
    />
  );
}

function AwardSection({ badges }: { badges: BadgeDto[] }) {
  const { t } = useTranslation();
  const [user, setUser] = useState<UserSummaryDto | null>(null);

  return (
    <section aria-labelledby="award-badge" className="space-y-3">
      <div className="space-y-1">
        <h2 id="award-badge" className="text-lg font-semibold">
          {t('configurations.badges.awardTitle')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t('configurations.badges.awardDescription')}
        </p>
      </div>
      <div className="min-w-0 space-y-3">
        <MemberSearch id="badge-user" selected={user} onSelect={setUser} />
        {user && <MemberBadges key={user.id} user={user} badges={badges} />}
      </div>
    </section>
  );
}

function MemberBadges({ user, badges }: { user: UserSummaryDto; badges: BadgeDto[] }) {
  const { t } = useTranslation();
  const onError = useNotifyError();
  const [badgeId, setBadgeId] = useState('');
  const earned = useBadgesOf(user.id);
  const award = useAwardBadge(user.id);
  const revoke = useRevokeBadge(user.id);
  const earnedIds = new Set(earned.data?.badges.map((badge) => badge.badgeId));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    award.mutate(badgeId, { onSuccess: () => setBadgeId(''), onError });
  };

  return (
    <div className="space-y-4">
      <h3 className="font-semibold">{user.name}</h3>
      {earned.data?.badges.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('configurations.badges.none')}</p>
      )}
      <ul className="flex flex-wrap gap-2 empty:hidden">
        {earned.data?.badges.map((badge) => (
          <li
            key={badge.badgeId}
            className="flex min-w-0 items-center gap-2 rounded-control bg-track py-1 pl-2 text-sm wrap-anywhere"
          >
            <BadgeImage url={badge.imageUrl} className="h-8 w-8" />
            {badge.name}
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('configurations.badges.revoke', { name: badge.name })}
              disabled={revoke.isPending}
              onClick={() => revoke.mutate(badge.badgeId, { onError })}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
        <div className="min-w-0 flex-1 basis-48">
          <Field id="badge-choice" label={t('configurations.badges.badge')}>
            <SettingChoice
              id="badge-choice"
              value={badgeId || null}
              onChange={setBadgeId}
              placeholder={t('common.choose')}
              required
              options={badges
                .filter((badge) => !earnedIds.has(badge.id))
                .map((badge) => ({
                  value: badge.id,
                  label: badge.name,
                }))}
            />
          </Field>
        </div>
        <Button type="submit" disabled={award.isPending}>
          {t('configurations.badges.award')}
        </Button>
      </form>
    </div>
  );
}

function CustomBadgesSection({ badges }: { badges: BadgeDto[] }) {
  const { t } = useTranslation();
  const [form, setForm] = useState<BadgeDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<BadgeDto | null>(null);
  const remove = useDeleteBadge();

  return (
    <section aria-labelledby="custom-badges" className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 id="custom-badges" className="text-lg font-semibold">
            {t('configurations.badges.customTitle')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t('configurations.badges.customDescription')}
          </p>
        </div>
        <Button onClick={() => setForm('new')}>
          <Plus className="size-4" aria-hidden="true" />
          {t('configurations.badges.new')}
        </Button>
      </header>
      {badges.length === 0 && <EmptyState>{t('common.noResults')}</EmptyState>}
      <Rows
        items={badges}
        names={[t('columns.badge'), t('columns.description'), '']}
        columns="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_6rem]"
      >
        {(badge) => (
          <>
            <RowTitle
              headingLevel={3}
              leading={<BadgeImage url={badge.imageUrl} className="size-9 shrink-0" />}
            >
              {badge.name}
            </RowTitle>
            <Cell>{badge.description}</Cell>
            <RowActions>
              <EditButton name={badge.name} onClick={() => setForm(badge)} />
              <SettingDelete name={badge.name} onClick={() => setDeleting(badge)} />
            </RowActions>
          </>
        )}
      </Rows>
      {form && (
        <BadgeDialog {...(form === 'new' ? {} : { badge: form })} onClose={() => setForm(null)} />
      )}
      {deleting && (
        <DeleteDialog
          title={t('dashboard.deleteTitle', { name: deleting.name })}
          description={t('configurations.badges.deleteText')}
          onClose={() => setDeleting(null)}
          onDelete={() => remove.mutateAsync(deleting.id)}
        />
      )}
    </section>
  );
}

function BadgeDialog({ badge, onClose }: { badge?: BadgeDto; onClose: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(badge?.name ?? '');
  const [description, setDescription] = useState(badge?.description ?? '');
  const [imageMediaId, setImageMediaId] = useState(badge?.imageMediaId ?? null);
  const save = useSaveBadge(badge?.id ?? null);

  const submit = () => save.mutateAsync({ name, description, imageMediaId });

  return (
    <FormDialog
      title={t(badge ? 'configurations.badges.edit' : 'configurations.badges.new')}
      submitLabel={t(badge ? 'common.save' : 'common.create')}
      onSubmit={submit}
      onClose={onClose}
    >
      <FormTabs
        sections={[
          {
            id: 'details',
            label: t('common.details'),
            content: (
              <>
                <TextField
                  id="badge-name"
                  label={t('configurations.badges.name')}
                  value={name}
                  onChange={setName}
                  required
                  maxLength={100}
                />
                <LongTextField
                  id="badge-description"
                  label={t('configurations.badges.description')}
                  value={description}
                  onChange={setDescription}
                  required
                  maxLength={500}
                />
              </>
            ),
          },
          {
            id: 'image',
            label: t('configurations.badges.image'),
            content: (
              <>
                <ImageField
                  id="badge-image"
                  label={t('configurations.badges.image')}
                  value={imageMediaId}
                  onChange={setImageMediaId}
                />
              </>
            ),
          },
        ]}
      />
    </FormDialog>
  );
}
