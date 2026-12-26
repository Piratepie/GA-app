const HOSTS = ['calendar.google.com', 'www.google.com'];
const ICAL_PATH = /^\/calendar\/ical\/([^/]+)\/(public|private-\w+)\/(?:basic|full)\.ics$/;

/**
 * The path of the iCal version of a Google Calendar, or null when the text is no address of one.
 * People also paste the link for sharing or embedding, which leads to the public address.
 *
 * The app only ever calls Google with this path, so nobody can make the server open another site.
 */
export function icalPathOf(address: string): string | null {
  if (!URL.canParse(address)) return null;
  const { protocol, hostname, pathname, searchParams } = new URL(address);
  if (!/^https?:$/.test(protocol) || !HOSTS.includes(hostname)) return null;

  const [, id, access] = ICAL_PATH.exec(pathname) ?? [];
  if (id && access) return icalPath(decode(id), access);
  if (!/^\/calendar(\/|$)/.test(pathname)) return null;
  const shared = searchParams.get('cid');
  return icalPath(searchParams.get('src') ?? (shared && fromBase64(shared)), 'public');
}

/** Every calendar has an ID that looks like an e-mail address. */
function icalPath(id: string | null, access: string): string | null {
  if (!id || !/^[^\s/\\]+@[\w.-]+$/.test(id)) return null;
  return `/calendar/ical/${encodeURIComponent(id)}/${access}/basic.ics`;
}

function decode(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

/** The link for sharing has the ID in base64. */
const fromBase64 = (text: string) =>
  text.includes('@') ? text : Buffer.from(text, 'base64').toString('utf8');
