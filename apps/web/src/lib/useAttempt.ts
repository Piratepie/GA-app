import { useState } from 'react';

/** Does something that can fail, and keeps whether it is busy and why it failed. */
export function useAttempt() {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  /** Resolves to whether it worked. */
  const attempt = async (action: () => unknown): Promise<boolean> => {
    setIsBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (failure) {
      setError(failure);
      return false;
    } finally {
      setIsBusy(false);
    }
  };
  return { isBusy, error, attempt, forgetError: () => setError(null) };
}
