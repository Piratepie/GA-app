import { readFile } from 'node:fs/promises';
import { PatchType, patchDocument, TextRun } from 'docx';
import { isoDay } from '../../core/dates.js';
import { withoutControlCharacters } from '../../core/text-document.js';
import type { GaEvent } from '../../generated/prisma/client.js';

/** The Word file of ESN. A new one only needs the same words between {{ and }}. */
const TEMPLATE = new URL('../../../assets/vote-delegation.docx', import.meta.url);
const TO_FILL_IN = '____________________';

type EventDays = Pick<GaEvent, 'startsOn' | 'endsOn'>;

/** Such as "12 January 2027" or "12–14 January 2027". Null while the first day is not known. */
export function daysOf({ startsOn, endsOn }: EventDays): string | null {
  if (!startsOn) return null;
  const format = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
  return endsOn && isoDay(endsOn) !== isoDay(startsOn)
    ? format.formatRange(startsOn, endsOn).replace(/\s*–\s*/, '–')
    : format.format(startsOn);
}

/** The letter to print or sign, with what the app knows. People write the rest themselves. */
export async function makeLetterToSign({
  event,
  isPractice,
  organisation,
  voter,
}: {
  event: Pick<GaEvent, 'name' | 'place'> & EventDays;
  isPractice: boolean;
  /** The name of the country. Null for an empty letter. */
  organisation: string | null;
  voter: string | null;
}): Promise<Buffer> {
  const values = {
    event: `${isPractice ? 'PRACTICE: ' : ''}${event.name}`,
    place: event.place ?? TO_FILL_IN,
    days: daysOf(event) ?? TO_FILL_IN,
    organisation: organisation ?? TO_FILL_IN.repeat(2),
    session: voter ? 'Whole event' : '',
    voter: voter ?? '',
  };
  return patchDocument({
    outputType: 'nodebuffer',
    data: await readFile(TEMPLATE),
    patches: Object.fromEntries(
      Object.entries(values).map(([key, value]) => [
        key,
        {
          type: PatchType.PARAGRAPH,
          children: [new TextRun(withoutControlCharacters(value))],
        },
      ]),
    ),
  });
}
