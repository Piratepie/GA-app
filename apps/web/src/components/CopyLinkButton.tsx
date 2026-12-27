import { Link2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { BASE_PATH } from '@/lib/basePath';

/** Copies the address of one item on a screen. `path` is an address in this app. */
export function useCopyLink() {
  const { t } = useTranslation();
  const { notify } = useToast();

  return async (path: string) => {
    const url = `${window.location.origin}${BASE_PATH}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      notify(t('common.link.copied'), 'success');
    } catch {
      // Refused by the browser: show the address, so that it can still be copied by hand.
      notify(t('common.link.failed', { url }), 'error');
    }
  };
}

export function CopyLinkButton({ path, to }: { path: string; to: string }) {
  const { t } = useTranslation();
  const copy = useCopyLink();
  return (
    <Button
      variant="ghost"
      size="icon"
      title={t('common.link.copy')}
      aria-label={`${t('common.link.copy')}: ${to}`}
      onClick={() => void copy(path)}
    >
      <Link2 className="h-4 w-4" aria-hidden="true" />
    </Button>
  );
}
