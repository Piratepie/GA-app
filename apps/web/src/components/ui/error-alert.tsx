import { useErrorMessage } from '@/lib/useErrorMessage';
import { Alert } from './alert';

/** Why something failed, or nothing as long as it did not. */
export function ErrorAlert({ error, className }: { error: unknown; className?: string }) {
  const errorMessage = useErrorMessage();
  return error ? (
    <Alert variant="error" className={className}>
      {errorMessage(error)}
    </Alert>
  ) : null;
}
