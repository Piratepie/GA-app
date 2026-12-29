import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { type ButtonProps, buttonVariants } from '@/components/ui/button';
import { EditorLink } from './editor-route';

/** A link next to the title of a page. On a phone only its icon is there. */
export function HeaderLink({
  to,
  icon: Icon,
  label,
  variant,
  opensEditor = false,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  variant?: ButtonProps['variant'];
  /** For the forms that open above the page. */
  opensEditor?: boolean;
}) {
  const Destination = opensEditor ? EditorLink : Link;
  return (
    <Destination to={to} title={label} className={buttonVariants({ variant, size: 'header' })}>
      <Icon className="size-4" aria-hidden="true" />
      <span className="max-sm:sr-only">{label}</span>
    </Destination>
  );
}
