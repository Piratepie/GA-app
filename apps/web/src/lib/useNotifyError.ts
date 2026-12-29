import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from './useErrorMessage';

/** For `onError` of something that is done with one tap, where no form can show the error. */
export function useNotifyError(): (error: unknown) => void {
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  return (error) => notify(errorMessage(error), 'error');
}
