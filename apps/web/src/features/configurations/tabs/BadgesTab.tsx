import type { BadgeDto, SaveBadgeInput, UserBadgeDto, UserSummaryDto } from '@ga-app/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeImage } from '@/components/badges/BadgeImage';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { ImageField } from '@/components/ui/image-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { useDebounced } from '@/lib/useDebounced';
import { useErrorMessage } from '@/lib/useErrorMessage';

const BADGES = ['badges'] as const;

function useBadgeMutation<TInput, TOutput>(mutationFn: (input: TInput) => Promise<TOutput>) {
  const queryClient = useQueryClient();
  return useMutation<TOutput, Error, TInput>({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BADGES }),
  });
}

export function BadgesTab() {
  const errorMessage = useErrorMessage();
  const { data, error } = useQuery({
    queryKey: [...BADGES, 'all'],
    queryFn: () => apiGet<{ badges: BadgeDto[] }>('/badges'),
  });
  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-64 w-full" />;
  return (
    <div className="space-y-6">
      <AwardCard badges={data.badges} />
      <CustomBadgesCard badges={data.badges.filter((badge) => !badge.isBuiltIn)} />
    </div>
  );
}

function AwardCard({ badges }: { badges: BadgeDto[] }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [user, setUser] = useState<UserSummaryDto | null>(null);
  const term = useDebounced(search.trim());
  const results = useQuery({
    queryKey: ['users', term],
    queryFn: () =>
      apiGet<{ users: UserSummaryDto[] }>(`/users?${new URLSearchParams({ search: term })}`),
    enabled: term.length >= 2,
    placeholderData: keepPreviousData,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('configurations.badges.awardTitle')}</CardTitle>
        <CardDescription>{t('configurations.badges.awardDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Field id="badge-user" label={t('configurations.badges.findMember')}>
          <Input
            id="badge-user"
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setUser(null);
            }}
          />
        </Field>
        {!user && term.length >= 2 && results.data && (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {results.data.users.length === 0 && (
              <li className="p-3 text-sm text-muted-foreground">{t('common.noResults')}</li>
            )}
            {results.data.users.map((found) => (
              <li key={found.id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full cursor-pointer flex-wrap items-center gap-x-2 px-3 text-left text-sm hover:bg-surface"
                  onClick={() => setUser(found)}
                >
                  <span className="font-medium">{found.name}</span>
                  <span className="text-muted-foreground">
                    {[found.id, found.section].filter(Boolean).join(', ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {user && <MemberBadges key={user.id} user={user} badges={badges} />}
      </CardContent>
    </Card>
  );
}

function MemberBadges({ user, badges }: { user: UserSummaryDto; badges: BadgeDto[] }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const [badgeId, setBadgeId] = useState('');
  const path = `/users/${encodeURIComponent(user.id)}/badges`;
  const earned = useQuery({
    queryKey: [...BADGES, 'user', user.id],
    queryFn: () => apiGet<{ badges: UserBadgeDto[] }>(path),
  });
  const award = useBadgeMutation((id: string) => apiPost<UserBadgeDto>(`${path}/${id}`));
  const revoke = useBadgeMutation((id: string) => apiDelete(`${path}/${id}`));
  const onError = (err: Error) => notify(errorMessage(err), 'error');
  const earnedIds = new Set(earned.data?.badges.map((badge) => badge.badgeId));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    award.mutate(badgeId, { onSuccess: () => setBadgeId(''), onError });
  };

  return (
    <div className="space-y-4 rounded-lg border border-border p-4">
      <h3 className="font-semibold">{user.name}</h3>
      {earned.data?.badges.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('configurations.badges.none')}</p>
      )}
      <ul className="flex flex-wrap gap-3">
        {earned.data?.badges.map((badge) => (
          <li
            key={badge.badgeId}
            className="flex items-center gap-2 rounded-lg border border-border py-1 pl-2 text-sm"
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
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
        <div className="min-w-48 flex-1">
          <Field id="badge-choice" label={t('configurations.badges.badge')}>
            <Select
              id="badge-choice"
              value={badgeId}
              onChange={(event) => setBadgeId(event.target.value)}
              required
            >
              <option value="">{t('common.choose')}</option>
              {badges
                .filter((badge) => !earnedIds.has(badge.id))
                .map((badge) => (
                  <option key={badge.id} value={badge.id}>
                    {badge.name}
                  </option>
                ))}
            </Select>
          </Field>
        </div>
        <Button type="submit" disabled={award.isPending}>
          {t('configurations.badges.award')}
        </Button>
      </form>
    </div>
  );
}

function CustomBadgesCard({ badges }: { badges: BadgeDto[] }) {
  const { t } = useTranslation();
  const [form, setForm] = useState<BadgeDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<BadgeDto | null>(null);
  const remove = useBadgeMutation((id: string) => apiDelete(`/badges/${id}`));

  return (
    <Card>
      <CardHeader className="flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <CardTitle>{t('configurations.badges.customTitle')}</CardTitle>
          <CardDescription>{t('configurations.badges.customDescription')}</CardDescription>
        </div>
        <Button onClick={() => setForm('new')}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('configurations.badges.new')}
        </Button>
      </CardHeader>
      <CardContent>
        {badges.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-foreground">{t('common.noResults')}</p>
        )}
        <ul className="divide-y divide-border">
          {badges.map((badge) => (
            <li key={badge.id} className="flex items-center gap-3 py-3">
              <BadgeImage url={badge.imageUrl} className="h-12 w-12 shrink-0" />
              <div className="min-w-0 flex-1 text-sm break-words">
                <p className="font-semibold">{badge.name}</p>
                <p className="text-muted-foreground">{badge.description}</p>
              </div>
              <Button
                size="icon"
                variant="outline"
                aria-label={t('dashboard.editItem', { name: badge.name })}
                onClick={() => setForm(badge)}
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                size="icon"
                variant="outline"
                aria-label={t('dashboard.deleteItem', { name: badge.name })}
                onClick={() => setDeleting(badge)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
      {form && (
        <BadgeDialog {...(form === 'new' ? {} : { badge: form })} onClose={() => setForm(null)} />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t('dashboard.deleteTitle', { name: deleting?.name ?? '' })}
        description={t('configurations.badges.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onClose={() => setDeleting(null)}
        onConfirm={() => (deleting ? remove.mutateAsync(deleting.id) : Promise.resolve())}
      />
    </Card>
  );
}

function BadgeDialog({ badge, onClose }: { badge?: BadgeDto; onClose: () => void }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [name, setName] = useState(badge?.name ?? '');
  const [description, setDescription] = useState(badge?.description ?? '');
  const [imageMediaId, setImageMediaId] = useState(badge?.imageMediaId ?? null);
  const save = useBadgeMutation((input: SaveBadgeInput) =>
    badge ? apiPut<BadgeDto>(`/badges/${badge.id}`, input) : apiPost<BadgeDto>('/badges', input),
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ name, description, imageMediaId }, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>
          {t(badge ? 'configurations.badges.edit' : 'configurations.badges.new')}
        </DialogTitle>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <Field id="badge-name" label={t('configurations.badges.name')}>
            <Input
              id="badge-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={100}
            />
          </Field>
          <Field id="badge-description" label={t('configurations.badges.description')}>
            <Textarea
              id="badge-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              required
              maxLength={500}
            />
          </Field>
          <ImageField
            id="badge-image"
            label={t('configurations.badges.image')}
            value={imageMediaId}
            onChange={setImageMediaId}
          />
          {save.error && <Alert variant="error">{errorMessage(save.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {t(badge ? 'common.save' : 'common.create')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
