import { REHEARSAL_PATH } from '@ga-app/shared';

/**
 * A rehearsal is this same web app, opened below /rehearsal. It then talks to the practice GA, which
 * has a server part and data of its own. Going in or out always loads the page again.
 */
export const IS_REHEARSAL =
  window.location.pathname === REHEARSAL_PATH ||
  window.location.pathname.startsWith(`${REHEARSAL_PATH}/`);

export const BASE_PATH = IS_REHEARSAL ? REHEARSAL_PATH : '';

/** Address of something on the server, for example `/media/images/1`. */
export function apiUrl(path: string): string {
  return `${BASE_PATH}/api/v1${path}`;
}

const MEDIA = '/api/v1/media/';

/** The server names files without the base path. These two add it for the browser and take it off. */
export const withBasePath = (json: string, basePath = BASE_PATH): string =>
  basePath ? json.replaceAll(MEDIA, basePath + MEDIA) : json;

export const withoutBasePath = (json: string, basePath = BASE_PATH): string =>
  basePath ? json.replaceAll(basePath + MEDIA, MEDIA) : json;
