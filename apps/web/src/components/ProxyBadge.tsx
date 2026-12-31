import { Handshake } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from './ui/badge';

/** Marks a vote that somebody else casts, with whom it was given to. The same on every page. */
export function ProxyBadge({ holder }: { holder?: string | undefined }) {
  const { t } = useTranslation();
  return (
    <Badge variant="default">
      <Handshake className="size-3.5" aria-hidden="true" />
      {holder ? t('delegations.proxyBy', { name: holder }) : t('delegations.proxy')}
    </Badge>
  );
}
