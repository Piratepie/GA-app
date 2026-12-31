import { Download, ExternalLink, Link2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { rowLink } from './rows';

export interface DocumentRow {
  id: string;
  title: string;
  url: string;
  /** Such as "pdf". Null for a page on the web. */
  extension: string | null;
  /** What helps to choose: the size of a file, or the website of a link. */
  note: string;
}

/** The colours that people know from other programs. */
const KINDS: readonly [extensions: readonly string[], colors: string][] = [
  [['pdf'], 'bg-danger-surface text-danger'],
  [['xls', 'xlsx', 'csv', 'ods'], 'bg-success-surface text-success'],
  [['ppt', 'pptx', 'odp'], 'bg-warning-surface text-warning'],
];

/** Documents and links to read, below each other. A click anywhere on a row opens it. */
export function DocumentRows({ documents }: { documents: readonly DocumentRow[] }) {
  return (
    <ul className="max-w-[44rem] divide-y divide-border border-y border-border">
      {documents.map((document) => (
        <DocumentLine key={document.id} document={document} />
      ))}
    </ul>
  );
}

function DocumentLine({ document }: { document: DocumentRow }) {
  const { title, url, extension, note } = document;
  const isWeb = /^https?:/.test(url);
  const Action = isWeb ? ExternalLink : Download;
  const colors = KINDS.find(([extensions]) => extension && extensions.includes(extension))?.[1];
  return (
    <li className="group relative flex min-h-14 items-center gap-3 py-2 pe-2 transition-colors hover:bg-surface">
      <span
        aria-hidden="true"
        className={cn(
          'grid h-9 w-11 shrink-0 place-items-center rounded-control text-xs font-bold tracking-wide uppercase',
          colors ?? 'bg-accent-surface text-accent-foreground',
        )}
      >
        {extension ?? <Link2 className="size-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <a
          href={url}
          {...(isWeb && { target: '_blank', rel: 'noopener noreferrer' })}
          className={cn(rowLink, 'block text-sm leading-snug font-semibold wrap-anywhere')}
        >
          {title}
        </a>
        <p className="text-sm leading-snug wrap-anywhere text-muted-foreground">{note}</p>
      </div>
      <Action
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
      />
    </li>
  );
}
