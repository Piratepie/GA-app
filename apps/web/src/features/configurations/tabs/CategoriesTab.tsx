import { CATEGORY_COLORS, type CategoryColor, type CategoryDto } from '@ga-app/shared';
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Badge, CategoryBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/lib/api';
import { CATEGORY_COLOR_STYLES } from '@/lib/categoryColors';
import { cn } from '@/lib/cn';
import {
  useArchiveCategory,
  useCategories,
  useCreateCategory,
  useDeleteCategory,
  useUnarchiveCategory,
  useUpdateCategory,
} from '../api';

export function CategoriesTab() {
  const { t } = useTranslation();
  const { notify } = useToast();

  const [showArchived, setShowArchived] = useState(false);
  const categoriesQuery = useCategories(showArchived);
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const archiveCategory = useArchiveCategory();
  const unarchiveCategory = useUnarchiveCategory();
  const deleteCategory = useDeleteCategory();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryDto | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState<CategoryColor>('ESNcyan');
  const [formError, setFormError] = useState<string | null>(null);

  const [deleting, setDeleting] = useState<CategoryDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setColor('ESNcyan');
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (cat: CategoryDto) => {
    setEditing(cat);
    setName(cat.name);
    setColor(cat.color);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Category name is required.');
      return;
    }

    try {
      if (editing) {
        await updateCategory.mutateAsync({
          id: editing.id,
          input: { name: name.trim(), color },
        });
        notify(t('configurations.categories.updated'), 'success');
      } else {
        await createCategory.mutateAsync({ name: name.trim(), color });
        notify(t('configurations.categories.created'), 'success');
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save category');
    }
  };

  const handleArchiveToggle = async (cat: CategoryDto) => {
    try {
      if (cat.archivedAt) {
        await unarchiveCategory.mutateAsync(cat.id);
        notify(t('configurations.categories.unarchivedMsg'), 'success');
      } else {
        await archiveCategory.mutateAsync(cat.id);
        notify(t('configurations.categories.archivedMsg'), 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleting) return;
    setDeleteError(null);
    try {
      await deleteCategory.mutateAsync(deleting.id);
      setDeleting(null);
      notify(t('configurations.categories.deleted'), 'success');
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.code === 'CATEGORY_IN_USE')) {
        setDeleteError(t('errors.CATEGORY_IN_USE'));
      } else {
        setDeleteError(err instanceof Error ? err.message : 'Failed to delete category');
      }
    }
  };

  const categories = categoriesQuery.data?.categories ?? [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <CardTitle>{t('configurations.categories.title')}</CardTitle>
            <CardDescription>{t('configurations.categories.description')}</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Switch
                id="categories-show-archived"
                checked={showArchived}
                onCheckedChange={setShowArchived}
                aria-label={t('common.showArchived')}
              />
              <label
                htmlFor="categories-show-archived"
                className="cursor-pointer text-sm font-medium text-foreground"
              >
                {t('common.showArchived')}
              </label>
            </div>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('configurations.categories.addCategory')}
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {categoriesQuery.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : categories.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t('common.noResults')}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {categories.map((cat) => (
                <li
                  key={cat.id}
                  className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryBadge color={cat.color} name={cat.name} />
                    {cat.archivedAt && <Badge variant="outline">{t('common.archived')}</Badge>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEdit(cat)}
                      aria-label={`Edit ${cat.name}`}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      {t('common.edit')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleArchiveToggle(cat)}
                      aria-label={`${cat.archivedAt ? 'Unarchive' : 'Archive'} ${cat.name}`}
                    >
                      {cat.archivedAt ? (
                        <>
                          <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                          {t('common.unarchive')}
                        </>
                      ) : (
                        <>
                          <Archive className="h-4 w-4" aria-hidden="true" />
                          {t('common.archive')}
                        </>
                      )}
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setDeleting(cat);
                        setDeleteError(null);
                      }}
                      aria-label={`Delete ${cat.name}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {t('common.delete')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogTitle>
            {editing
              ? t('configurations.categories.editCategory')
              : t('configurations.categories.addCategory')}
          </DialogTitle>
          <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-4">
            {formError && <Alert variant="error">{formError}</Alert>}
            <div className="space-y-1.5">
              <Label htmlFor="cat-name-input">{t('configurations.categories.nameLabel')}</Label>
              <Input
                id="cat-name-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={100}
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-foreground">
                {t('configurations.categories.colorLabel')}
              </legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {CATEGORY_COLORS.map((c) => {
                  const style = CATEGORY_COLOR_STYLES[c];
                  const selected = color === c;
                  const radioId = `cat-color-${c}`;
                  return (
                    <label
                      key={c}
                      htmlFor={radioId}
                      className={cn(
                        'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-all focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring',
                        selected
                          ? 'ring-2 ring-primary ring-offset-2'
                          : 'opacity-90 hover:opacity-100',
                      )}
                      style={{
                        backgroundColor: style.bg,
                        color: style.fg,
                        borderColor: style.border,
                      }}
                    >
                      <input
                        id={radioId}
                        type="radio"
                        name="category-color"
                        value={c}
                        checked={selected}
                        onChange={() => setColor(c)}
                        className="h-4 w-4 shrink-0 cursor-pointer accent-current"
                      />
                      <span className="truncate">{t(`configurations.categories.colors.${c}`)}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setFormOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={createCategory.isPending || updateCategory.isPending}>
                {editing ? t('common.save') : t('common.create')}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogTitle>{t('configurations.categories.deleteTitle')}</DialogTitle>
          <DialogDescription>
            {t('configurations.categories.deleteDescription', { name: deleting?.name ?? '' })}
          </DialogDescription>
          {deleteError && (
            <Alert variant="error" className="mt-4">
              {deleteError}
            </Alert>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleDeleteConfirm()}
              disabled={deleteCategory.isPending}
            >
              {t('common.delete')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
