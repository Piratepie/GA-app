/** What people find behind a link, from its address alone, because the app never opens it. */
export type LinkKind =
  | 'form'
  | 'document'
  | 'folder'
  | 'meeting'
  | 'video'
  | 'chat'
  | 'social'
  | 'map'
  | 'wiki'
  | 'website';

/** The first one that fits. Each is compared with the address without `https://` and `www.`. */
const PATTERNS: readonly [LinkKind, RegExp][] = [
  ['form', /^(forms?\.|docs\.google\.com\/forms|([\w-]+\.)?typeform\.com|([\w-]+\.)?jotform\.com)/],
  ['map', /^(maps\.|goo\.gl\/maps|google\.[a-z.]+\/maps|openstreetmap\.org)/],
  ['folder', /^(drive\.google\.com|dropbox\.com|([\w-]+\.)?sharepoint\.com|onedrive\.)/],
  ['meeting', /^(meet\.google\.com|([\w-]+\.)?zoom\.us|teams\.microsoft\.com)/],
  ['video', /^(youtube\.com|youtu\.be|vimeo\.com)/],
  ['chat', /^(t\.me|wa\.me|chat\.whatsapp\.com|discord\.(gg|com)|([\w-]+\.)?slack\.com)/],
  ['social', /^(instagram\.com|facebook\.com|linkedin\.com|tiktok\.com)/],
  ['document', /^docs\.google\.com|\.(pdf|docx?|xlsx?|pptx?|odt)$/],
  ['wiki', /^([\w-]+\.)?wiki[\w-]*\./],
];

export function linkKind(address: string): LinkKind {
  const { hostname, pathname } = new URL(address);
  const place = hostname.replace(/^www\./, '') + pathname.toLowerCase();
  return PATTERNS.find(([, pattern]) => pattern.test(place))?.[0] ?? 'website';
}
