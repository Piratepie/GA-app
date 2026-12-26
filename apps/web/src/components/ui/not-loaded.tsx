import { useErrorMessage } from '@/lib/useErrorMessage';
import { Alert } from './alert';
import { Skeleton } from './skeleton';

/**
 * Goes where something will be once it is loaded: a placeholder, or why it did not arrive. Ask for
 * the data and not for the error, so `if (!data) return <NotLoaded error={error} />`. What is on
 * the screen is fetched again all the time, and one failure must not take away a page on which
 * somebody is typing.
 */
export function NotLoaded({ error, className = 'h-64' }: { error: unknown; className?: string }) {
  const errorMessage = useErrorMessage();
  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  return <Skeleton className={`${className} w-full`} />;
}
