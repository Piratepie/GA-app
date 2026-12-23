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
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <span className="w-6 shrink-0 text-right tabular-nums">{place}.</span>
      {/* On a phone the buttons go below, so that the title keeps a readable width. */}
      <div className="min-w-48 flex-1">
        <SpeakerName speaker={speaker} />
        <SpeakerSubject speaker={speaker} />
      </div>
      <div className="ml-auto flex items-center gap-3 empty:hidden">{children}</div>
      {speaker.context && (
        <div className="w-full pl-9">
          <SpeakerContext speaker={speaker} />
        </div>
      )}
    </li>
  );
}
