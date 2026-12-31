import { toStreamPlayer } from '@ga-app/shared';
import { ExternalLink, Play } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

/** Remembers in this tab which stream somebody is watching, for when they come back from a vote. */
const WATCHING_KEY = 'watching-stream';

/**
 * The stream of the plenary. The player comes from another company, so nothing is requested from it
 * until somebody chooses to watch (HANDOFF, Decision 6).
 */
export function LiveStream({ url }: { url: string | null }) {
  const { t } = useTranslation();
  const [watching, setWatching] = useState(() => sessionStorage.getItem(WATCHING_KEY));
  const [consenting, setConsenting] = useState(false);
  if (!url) return null;

  const player = toStreamPlayer(url);
  const isWatching = player !== null && watching === url;
  const watch = () => {
    sessionStorage.setItem(WATCHING_KEY, url);
    setWatching(url);
    setConsenting(false);
  };
  const hide = () => {
    sessionStorage.removeItem(WATCHING_KEY);
    setWatching(null);
  };

  if (!player) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: 'outline' })}
      >
        <ExternalLink className="h-4 w-4" aria-hidden="true" />
        {t('stream.open')}
      </a>
    );
  }

  return (
    <section aria-labelledby={isWatching ? 'live-stream' : undefined} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {isWatching && (
          <h2 id="live-stream" className="text-lg font-semibold">
            {t('stream.title')}
          </h2>
        )}
        <Button
          variant="outline"
          aria-haspopup={isWatching ? undefined : 'dialog'}
          onClick={isWatching ? hide : () => setConsenting(true)}
        >
          {!isWatching && <Play className="h-4 w-4" aria-hidden="true" />}
          {t(isWatching ? 'stream.hide' : 'stream.title')}
        </Button>
      </div>
      {isWatching && (
        <>
          <iframe
            src={player.src}
            title={t('stream.title')}
            className="aspect-video w-full rounded-lg border-0"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
          />
          <p className="text-sm text-muted-foreground">{t('stream.delay')}</p>
        </>
      )}
      <Dialog open={consenting} onOpenChange={setConsenting}>
        <DialogContent>
          <DialogTitle>{t('stream.title')}</DialogTitle>
          <DialogDescription>
            {t('stream.privacy', { provider: player.provider })}
          </DialogDescription>
          <Button className="mt-4" onClick={watch}>
            {t('stream.watch')}
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
