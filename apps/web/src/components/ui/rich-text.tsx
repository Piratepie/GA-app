import parse from 'html-react-parser';
import { cn } from '@/lib/cn';

/** Shows HTML that the server already sanitised, as React elements instead of raw markup. */
export function RichText({ html, className }: { html: string; className?: string }) {
  if (!html) return null;
  return <div className={cn('rich-text', className)}>{parse(html)}</div>;
}
