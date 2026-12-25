import type { SpeakerDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { SpeakerContext } from './SpeakerContext';
import { SpeakerName } from './SpeakerName';
import { SpeakerSubject } from './SpeakerSubject';

/** Somebody who waits: their place, name and subject, and the context folded below it. */
export function SpeakerRow({
  speaker,
  place,
  children,
}: {
  speaker: SpeakerDto;
  place: number;
  /** The buttons. */
  children?: ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 pt-3 pb-1">
      <span className="w-6 shrink-0 text-right tabular-nums">{place}.</span>
      <div className="min-w-0 flex-1">
        <SpeakerName speaker={speaker} />
        <SpeakerSubject speaker={speaker} />
        {/* On one line, so that the list stays short on a phone. */}
        <div className="flex min-h-2 items-start gap-2">
          <div className="min-w-0 flex-1">
            <SpeakerContext speaker={speaker} />
          </div>
          <div className="flex shrink-0 empty:hidden">{children}</div>
        </div>
      </div>
    </li>
  );
}
