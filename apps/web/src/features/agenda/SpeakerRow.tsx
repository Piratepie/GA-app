import type { SpeakerDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { SpeakerContext } from './SpeakerContext';
import { SpeakerName } from './SpeakerName';
import { SpeakerSubject } from './SpeakerSubject';

/** Somebody who waits: their place, name and subject, with context on demand. */
export function SpeakerRow({
  speaker,
  place,
  below,
  children,
}: {
  speaker: SpeakerDto;
  place: number;
  below?: ReactNode;
  /** Small buttons at the end of the row. */
  children?: ReactNode;
}) {
  return (
    <li data-row={speaker.id} className="flex items-start gap-3 py-2">
      <span className="w-5 shrink-0 font-semibold text-muted-foreground tabular-nums">{place}</span>
      <div className="min-w-0 flex-1 leading-snug">
        <SpeakerName speaker={speaker} />
        <SpeakerSubject speaker={speaker} className="mt-1 text-sm" />
        <SpeakerContext speaker={speaker} />
        {below}
      </div>
      <div className="-me-1 flex shrink-0 empty:hidden">{children}</div>
    </li>
  );
}
