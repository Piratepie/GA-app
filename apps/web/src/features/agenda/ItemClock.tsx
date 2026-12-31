import type { AgendaItemDto } from '@ga-app/shared';
import { ItemDuration } from './ItemTime';

/** On the projector: how long the assembly is busy with an item, against its planned minutes. */
export function ItemClock({ item }: { item: AgendaItemDto }) {
  if (!item.startedAt) return null;
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 tabular-nums" data-testid="item-clock">
      <ItemDuration item={item} isCurrent />
    </p>
  );
}
