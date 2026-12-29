export interface EmailBlock {
  kind: 'text' | 'button';
  start: number;
  end: number;
  html: string;
  text: string;
}

const editableTags = [
  'a',
  'b',
  'blockquote',
  'br',
  'em',
  'h2',
  'h3',
  'i',
  'li',
  'ol',
  'p',
  's',
  'strike',
  'strong',
  'u',
  'ul',
];
const linkAttributes = ['href', 'target', 'rel'];

/** Only replace the contents of edited text and buttons. Layout, links and untouched blocks stay as written. */
export function readEmailBlocks(source: string): EmailBlock[] {
  const blocks: EmailBlock[] = [];
  const template = document.createElement('template');
  const elements =
    /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<mj-raw\b(?:"[^"]*"|'[^']*'|[^'">])*?>[\s\S]*?<\/mj-raw\s*>|<mj-(?:text|button)\b(?:"[^"]*"|'[^']*'|[^'">])*?\/>|(<mj-(text|button)\b(?:"[^"]*"|'[^']*'|[^'">])*?>)([\s\S]*?)<\/mj-\2\s*>/gi;
  for (const match of source.matchAll(elements)) {
    const [, opening, tag, html] = match;
    if (!opening || !tag || html === undefined) continue;
    if (/\{\{(?:\{|\s*[#/>!~^&])/.test(html)) continue;
    const kind = tag.toLowerCase() === 'button' ? 'button' : 'text';
    template.innerHTML = html;
    if (
      [...template.content.querySelectorAll('*')].some((element) => {
        if (kind === 'button' || !editableTags.includes(element.localName)) return true;
        return [...element.attributes].some(
          ({ name, value }) =>
            element.localName !== 'a' ||
            !linkAttributes.includes(name) ||
            (name === 'href' && value.includes('{{')),
        );
      })
    )
      continue;
    const start = match.index + opening.length;
    blocks.push({
      kind,
      start,
      end: start + html.length,
      html,
      text: (template.content.textContent ?? '').trim(),
    });
  }
  return blocks;
}

export function writeEmailBlocks(
  source: string,
  blocks: readonly EmailBlock[],
  changes: Readonly<Record<number, string>>,
): string {
  let offset = 0;
  let result = '';
  for (const block of blocks) {
    const changed = changes[block.start];
    if (changed === undefined) continue;
    result +=
      source.slice(offset, block.start) + (block.kind === 'button' ? escapeText(changed) : changed);
    offset = block.end;
  }
  return offset ? result + source.slice(offset) : source;
}

function escapeText(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
