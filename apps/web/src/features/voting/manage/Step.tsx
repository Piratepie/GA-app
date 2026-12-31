import type { ReactNode } from 'react';
import { Section } from '@/components/layout/Section';

/** A part of the controls of a vote, with its title. */
export function Step({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: string;
  /** At the end of the line with the title. */
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Section title={title} actions={actions}>
      {description && <p className="max-w-prose text-sm text-muted-foreground">{description}</p>}
      {children}
    </Section>
  );
}
