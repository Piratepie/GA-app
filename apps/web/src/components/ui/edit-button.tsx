import { Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EditorLink } from '@/components/layout/editor-route';
import { Button, buttonVariants } from './button';

type EditButtonProps = {
  /** What it edits. Leave it out when that is the page itself. */
  name?: string;
  /** When it edits only one side of it. */
  label?: string;
} & ({ to: string } | { onClick: () => void });

/** The pencil: the same everywhere. It opens the form at once. */
export function EditButton({ name, label: ownVerb, ...action }: EditButtonProps) {
  const { t } = useTranslation();
  const verb = ownVerb ?? t('common.edit');
  const label = name === undefined ? verb : `${verb}: ${name}`;
  const icon = <Pencil className="size-4" aria-hidden="true" />;
  if ('to' in action) {
    return (
      <EditorLink
        to={action.to}
        aria-label={label}
        title={verb}
        className={buttonVariants({ variant: 'ghost', size: 'icon' })}
      >
        {icon}
      </EditorLink>
    );
  }
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={verb}
      aria-haspopup="dialog"
      onClick={action.onClick}
    >
      {icon}
    </Button>
  );
}
