import { Tabs as BaseTabs } from '@base-ui/react/tabs';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Tabs({
  value,
  onValueChange,
  children,
}: {
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <BaseTabs.Root
      value={value}
      onValueChange={(next) => {
        if (typeof next === 'string') onValueChange(next);
      }}
      className="w-full"
    >
      {children}
    </BaseTabs.Root>
  );
}

export function TabsList({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <BaseTabs.List
      className={cn('flex w-full items-center gap-1 overflow-x-auto sm:gap-3', className)}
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
        'min-h-11 shrink-0 cursor-pointer border-b-2 border-transparent px-2 py-2 text-sm font-semibold text-muted-foreground transition-colors -outline-offset-2 hover:text-foreground data-[active]:border-primary data-[active]:text-foreground sm:pointer-fine:min-h-10',
        className,
      )}
    >
      {children}
    </BaseTabs.Tab>
  );
}

/** A tab for a list, with how many things are in it. */
export function CountedTab({
  value,
  label,
  count,
}: {
  value: string;
  label: string;
  count: number;
}) {
  return (
    <TabsTrigger value={value} className="whitespace-nowrap">
      {label}
      <span className="ms-1.5 font-normal text-muted-foreground tabular-nums">{count}</span>
    </TabsTrigger>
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
    <BaseTabs.Panel
      value={value}
      keepMounted={keepMounted}
      className={cn('settle-in pt-3 sm:pt-5', className)}
    >
      {children}
    </BaseTabs.Panel>
  );
}

export interface TabItem {
  id: string;
  label: string;
  /** How many things are in it. */
  count?: number;
  content: ReactNode;
  /** Keeps what was typed in this tab while another one is open. */
  keepMounted?: boolean;
}

/** Parts of a page or form, one at a time. A single part is shown without a tab. */
export function TabSet({
  tabs,
  value,
  onValueChange,
}: {
  tabs: readonly TabItem[];
  value: string;
  onValueChange: (id: string) => void;
}) {
  if (tabs.length === 1) return tabs[0]?.content;
  return (
    <Tabs value={value} onValueChange={onValueChange}>
      <TabsList>
        {tabs.map(({ id, label, count }) =>
          count === undefined ? (
            <TabsTrigger key={id} value={id}>
              {label}
            </TabsTrigger>
          ) : (
            <CountedTab key={id} value={id} label={label} count={count} />
          ),
        )}
      </TabsList>
      {tabs.map(({ id, content, keepMounted = false }) => (
        <TabsContent key={id} value={id} keepMounted={keepMounted}>
          {content}
        </TabsContent>
      ))}
    </Tabs>
  );
}
