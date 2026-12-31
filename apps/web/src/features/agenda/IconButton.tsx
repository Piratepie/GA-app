import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** A button without text, which says what it does when somebody points at it. */
export function IconButton({
  label,
  icon: Icon,
  ...props
}: {
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button variant="ghost" size="icon" aria-label={label} title={label} {...props}>
      <Icon className="size-4" aria-hidden="true" />
    </Button>
  );
}
