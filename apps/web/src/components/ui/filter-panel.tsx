import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { ListFilter } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './button';
import { DialogContent, DialogTitle } from './dialog';
import { Field } from './field';
import { Input } from './input';

/** A search field that is always there, and one place for the other filters. */
export function FilterPanel({
  id,
  label,
  search,
  onSearch,
  active,
  children,
}: {
  /** Of the search field. */
  id: string;
  label?: string;
  search: string;
  onSearch: (search: string) => void;
  /** The values of the other filters; those that are not empty are counted. */
  active: readonly (string | boolean)[];
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const activeCount = active.filter(Boolean).length;
  const name = label ?? t('common.search');
  return (
    <div className="flex items-center gap-2 not-last:pb-3">
      <div className="min-w-0 flex-1">
        <Field id={id} label={name} isLabelHidden>
          <Input
            id={id}
            type="search"
            placeholder={name}
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
        </Field>
      </div>
      <BaseDialog.Root>
        <BaseDialog.Trigger render={<Button variant="outline" />}>
          <ListFilter className="size-4" aria-hidden="true" />
          {activeCount ? t('common.filtersActive', { count: activeCount }) : t('common.filters')}
        </BaseDialog.Trigger>
        <DialogContent
          bodyClassName="space-y-3 @container"
          hasCloseIcon={false}
          footer={
            <div className="flex justify-end">
              <BaseDialog.Close render={<Button className="w-full sm:w-auto" />}>
                {t('common.close')}
              </BaseDialog.Close>
            </div>
          }
        >
          <DialogTitle>{t('common.filters')}</DialogTitle>
          <div className="grid items-start gap-2.5 @min-[16rem]:grid-cols-2 sm:gap-3">
            {children}
          </div>
        </DialogContent>
      </BaseDialog.Root>
    </div>
  );
}
