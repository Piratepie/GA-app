import { strFromU8, unzipSync } from 'fflate';

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
};

/** The text of a .docx file, with one line per paragraph or table cell. */
export function docxText(file: ArrayBuffer): string {
  const xml = unzipSync(new Uint8Array(file))['word/document.xml'];
  if (!xml) throw new Error('Not a Word document');
  return strFromU8(xml)
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&\w+;/g, (entity) => ENTITIES[entity] ?? entity);
}
