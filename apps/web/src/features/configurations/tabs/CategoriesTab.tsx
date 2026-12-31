import { CATEGORY_COLORS, type CategoryColor, type CategoryDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { EditButton } from '@/components/ui/edit-button';
import { EmptyState } from '@/components/ui/empty-state';
import { TextField } from '@/components/ui/fields';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Cell, RowActions, Rows, RowTitle } from '@/components/ui/rows';
import { CATEGORY_COLOR_STYLES } from '@/lib/categoryColors';
import { cn } from '@/lib/cn';
import { ArchivableDialog, ArchivableHead } from '../Archivable';
import { useArchiveCategory, useCategories, useDeleteCategory, useSaveCategory } from '../queries';

export function CategoriesTab() {
  const { t } = useTranslation();
  const [showsArchived, setShowsArchived] = useState(false);
  const { data, error } = useCategories(showsArchived);
  const [form, setForm] = useState<CategoryDto | 'new' | null>(null);

  return (
    <div className="space-y-5">
      <ArchivableHead
        kind="categories"
        showsArchived={showsArchived}
        onShowArchived={setShowsArchived}
        onAdd={() => setForm('new')}
      />
      {!data && <NotLoaded error={error} />}
      {data?.categories.length === 0 && <EmptyState>{t('common.noResults')}</EmptyState>}
      <Rows
        items={data?.categories ?? []}
        names={[t('columns.category'), t('columns.status'), '']}
        columns="lg:grid-cols-[minmax(0,1fr)_8rem_3rem]"
      >
        {(category) => (
          <>
            <RowTitle
              leading={
                <span
                  aria-hidden="true"
                  className="size-4 shrink-0 rounded-full border"
                  style={{
                    backgroundColor: CATEGORY_COLOR_STYLES[category.color].bg,
                    borderColor: CATEGORY_COLOR_STYLES[category.color].border,
                  }}
                />
              }
            >
              {category.name}
            </RowTitle>
            <Cell>
              {category.archivedAt && <Badge variant="secondary">{t('common.archived')}</Badge>}
            </Cell>
            <RowActions>
              <EditButton name={category.name} onClick={() => setForm(category)} />
            </RowActions>
          </>
        )}
      </Rows>
      {form && (
        <CategoryDialog category={form === 'new' ? null : form} onClose={() => setForm(null)} />
      )}
    </div>
  );
}

function CategoryDialog({
  category,
  onClose,
}: {
  category: CategoryDto | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(category?.name ?? '');
  const [color, setColor] = useState<CategoryColor>(category?.color ?? 'ESNcyan');
  return (
    <ArchivableDialog
      kind="categories"
      entry={category}
      input={{ name: name.trim(), color }}
      save={useSaveCategory(category?.id ?? null)}
      archive={useArchiveCategory()}
      remove={useDeleteCategory()}
      onClose={onClose}
    >
      <TextField
        id="cat-name-input"
        label={t('configurations.categories.nameLabel')}
        value={name}
        onChange={setName}
        required
        maxLength={100}
      />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-foreground">
          {t('configurations.categories.colorLabel')}
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CATEGORY_COLORS.map((option) => (
            <ColorChoice
              key={option}
              color={option}
              isChosen={option === color}
              onChoose={() => setColor(option)}
            />
          ))}
        </div>
      </fieldset>
    </ArchivableDialog>
  );
}

function ColorChoice({
  color,
  isChosen,
  onChoose,
}: {
  color: CategoryColor;
  isChosen: boolean;
  onChoose: () => void;
}) {
  const { t } = useTranslation();
  const style = CATEGORY_COLOR_STYLES[color];
  const id = `cat-color-${color}`;
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-all focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring',
        isChosen ? 'ring-2 ring-primary ring-offset-2' : 'opacity-90 hover:opacity-100',
      )}
      style={{ backgroundColor: style.bg, color: style.fg, borderColor: style.border }}
    >
      <input
        id={id}
        type="radio"
        name="category-color"
        value={color}
        checked={isChosen}
        onChange={onChoose}
        className="h-4 w-4 shrink-0 cursor-pointer accent-current"
      />
      <span className="truncate">{t(`configurations.categories.colors.${color}`)}</span>
    </label>
  );
}
