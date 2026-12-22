import { Tabs as BaseTabs } from '@base-ui/react/tabs';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Tabs({
  value,
  onValueChange,
  className,
  children,
}: {
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <BaseTabs.Root
      value={value}
      onValueChange={(next) => {
        if (typeof next === 'string') onValueChange(next);
      }}
      className={cn('w-full', className)}
    >
      {children}
    </BaseTabs.Root>
  );
}

export function TabsList({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <BaseTabs.List
      className={cn(
        'flex w-full items-center gap-1 overflow-x-auto border-b border-border pb-px',
        className,
      )}
    >
      {children}
    </BaseTabs.List>
  );
}

export function TabsTrigger({
  value,
  className,
  children,
}: {
  value: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <BaseTabs.Tab
      value={value}
      className={cn(
        'min-h-11 shrink-0 cursor-pointer border-b-2 border-transparent px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground data-[active]:border-primary data-[active]:font-semibold data-[active]:text-primary',
        className,
      )}
    >
      {children}
    </BaseTabs.Tab>
  );
}

export function TabsContent({
  value,
  className,
  keepMounted = false,
  children,
}: {
  value: string;
  /** Keeps what was typed in this tab while another one is open. */
  keepMounted?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <BaseTabs.Panel value={value} keepMounted={keepMounted} className={cn('pt-6', className)}>
      {children}
    </BaseTabs.Panel>
  );
}
