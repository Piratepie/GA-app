/** The only other websites whose player may load inside the app. The content policy uses this list. */
export const STREAM_PLAYER_ORIGINS = {
  YouTube: 'https://www.youtube-nocookie.com',
  Vimeo: 'https://player.vimeo.com',
} as const;

export interface StreamPlayer {
  provider: keyof typeof STREAM_PLAYER_ORIGINS;
  /** The address of the player itself, for in an iframe. */
  src: string;
}

const YOUTUBE_HOSTS = new Set(['youtube.com', 'youtube-nocookie.com']);
const YOUTUBE_VIDEO_PATHS = new Set(['live', 'embed', 'shorts']);
const YOUTUBE_ID = /^[\w-]{11}$/;
const VIMEO_ID = /^\d+$/;
const VIMEO_HASH = /^[\da-f]+$/i;

/**
 * Turns the address that somebody copied into the address of its player. Null when it cannot play
 * inside the app, such as a Zoom meeting; people then open it in a new tab.
 */
export function toStreamPlayer(address: string): StreamPlayer | null {
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  const host = url.hostname.replace(/^(www|m)\./, '');
  const path = url.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') return youTubePlayer(path[0]);
  if (YOUTUBE_HOSTS.has(host)) {
    const [kind = '', id] = path;
    if (kind === 'watch') return youTubePlayer(url.searchParams.get('v'));
    return YOUTUBE_VIDEO_PATHS.has(kind) ? youTubePlayer(id) : null;
  }
  if (host === 'vimeo.com') return vimeoPlayer(path[0], path[1]);
  if (host === 'player.vimeo.com' && path[0] === 'video') {
    return vimeoPlayer(path[1], url.searchParams.get('h'));
  }
  return null;
}

function youTubePlayer(id: string | null | undefined): StreamPlayer | null {
  if (!id || !YOUTUBE_ID.test(id)) return null;
  return {
    provider: 'YouTube',
    src: `${STREAM_PLAYER_ORIGINS.YouTube}/embed/${id}?autoplay=1&playsinline=1&rel=0`,
  };
}

/** An unlisted video only plays with the hash from its address. */
function vimeoPlayer(id: string | undefined, hash: string | null | undefined): StreamPlayer | null {
  if (!id || !VIMEO_ID.test(id)) return null;
  const query = new URLSearchParams({ autoplay: '1', playsinline: '1', dnt: '1' });
  if (hash && VIMEO_HASH.test(hash)) query.set('h', hash);
  return { provider: 'Vimeo', src: `${STREAM_PLAYER_ORIGINS.Vimeo}/video/${id}?${query}` };
}
