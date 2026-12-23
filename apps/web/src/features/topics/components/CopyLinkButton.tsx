import { Link2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';

/** Copies the address of one question, answer or message. `path` is an address in this app. */
export function CopyLinkButton({ path, to }: { path: string; to: string }) {
  const { t } = useTranslation();
  const { notify } = useToast();

  const copy = async () => {
    const url = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      notify(t('topics.link.copied'), 'success');
    } catch {
      // Refused by the browser: show the address, so that it can still be copied by hand.
      notify(t('topics.link.failed', { url }), 'error');
    }
  };

  return (
    <Button
      variant="ghost"
      aria-label={`${t('topics.link.copy')}: ${to}`}
      onClick={() => void copy()}
    >
      <Link2 className="h-4 w-4" aria-hidden="true" />
      {t('topics.link.copy')}
    </Button>
  );
}
