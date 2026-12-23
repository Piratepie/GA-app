import { diffWordsWithSpace } from 'diff';

export interface TextPart {
  key: number;
  text: string;
  isChanged: boolean;
}

/** Both texts cut into parts, with what is only in that text marked. */
export function compareTexts(
  current: string,
  proposed: string,
): { current: TextPart[]; proposed: TextPart[] } {
  const parts = diffWordsWithSpace(current, proposed).map((part, key) => ({ ...part, key }));
  const toPart = ({ key, value, added, removed }: (typeof parts)[number]): TextPart => ({
    key,
    text: value,
    isChanged: added || removed,
  });
  return {
    current: parts.filter((part) => !part.added).map(toPart),
    proposed: parts.filter((part) => !part.removed).map(toPart),
  };
}
