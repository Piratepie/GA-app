import parse, { type DOMNode, type Element } from 'html-react-parser';
import { cn } from '@/lib/cn';
import { type DocumentRow, DocumentRows } from './document-rows';

/** Shows HTML that the server already sanitised, as React elements instead of raw markup. */
export function RichText({ html, className }: { html: string; className?: string }) {
  if (!html) return null;
  return (
    <div className={cn('rich-text', className)}>
      {parse(html, {
        replace: (node) => {
          const documents = isElement(node) && node.name === 'ul' ? linksOf(node) : null;
          return documents ? <DocumentRows documents={documents} /> : undefined;
        },
      })}
    </div>
  );
}

const isElement = (node: DOMNode): node is Element => node.type === 'tag';

const textOf = (node: DOMNode): string => {
  if (node.type === 'text') return (node as DOMNode & { data: string }).data;
  return isElement(node) ? (node.children as DOMNode[]).map(textOf).join('') : '';
};

/** Without the white space between tags. */
const partsOf = (element: Element): DOMNode[] =>
  (element.children as DOMNode[]).filter((node) => isElement(node) || textOf(node).trim());

/** The links of a list that has nothing else: those are documents to read. Null for any other list. */
function linksOf(list: Element): DocumentRow[] | null {
  const rows = partsOf(list).map((entry, index) => {
    let node: DOMNode | undefined = entry;
    // The editor puts a paragraph in every entry.
    while (node && isElement(node) && (node.name === 'li' || node.name === 'p')) {
      const parts = partsOf(node);
      node = parts.length === 1 ? parts[0] : undefined;
    }
    const url = node && isElement(node) && node.name === 'a' ? node.attribs.href : undefined;
    if (!node || !url || !/^https?:\/\//.test(url) || !URL.canParse(url)) return null;
    const { host, pathname } = new URL(url);
    return {
      id: `${index} ${url}`,
      title: textOf(node).trim() || url,
      url,
      extension:
        /\.(pdf|docx?|xlsx?|pptx?|csv|od[tsp])$/i.exec(pathname)?.[1]?.toLowerCase() ?? null,
      note: host.replace(/^www\./, ''),
    };
  });
  return rows.length > 0 && rows.every((row) => row !== null) ? rows : null;
}
