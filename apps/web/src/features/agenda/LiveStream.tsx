import { toStreamPlayer } from '@ga-app/shared';
import { ExternalLink, Play } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

/** Remembers in this tab which stream somebody is watching, for when they come back from a vote. */
const WATCHING_KEY = 'watching-stream';

/**
 * The stream of the plenary. The player comes from another company, so nothing is requested from it
 * until somebody chooses to watch (HANDOFF, Decision 6).
 */
export function LiveStream({ url }: { url: string | null }) {
  const { t } = useTranslation();
  const [watching, setWatching] = useState(() => sessionStorage.getItem(WATCHING_KEY));
  if (!url) return null;

  const player = toStreamPlayer(url);
  const isWatching = player !== null && watching === url;
  const watch = () => {
    sessionStorage.setItem(WATCHING_KEY, url);
    setWatching(url);
  };
  const hide = () => {
    sessionStorage.removeItem(WATCHING_KEY);
    setWatching(null);
  };

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t('stream.title')}</h2>
        {isWatching && (
          <Button variant="outline" onClick={hide}>
            {t('stream.hide')}
          </Button>
        )}
        {player && !isWatching && (
          <Button onClick={watch}>
            <Play className="h-4 w-4" aria-hidden="true" />
            {t('stream.watch')}
          </Button>
        )}
        {!player && (
          <a href={url} target="_blank" rel="noopener noreferrer" className={buttonVariants()}>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            {t('stream.open')}
          </a>
        )}
      </div>
      {isWatching && (
        <iframe
          src={player.src}
          title={t('stream.title')}
          className="aspect-video w-full rounded-lg border-0"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
        />
      )}
      <p className="text-sm text-muted-foreground">
        {player && !isWatching
          ? t('stream.privacy', { provider: player.provider })
          : t('stream.delay')}
      </p>
    </Card>
  );
}
