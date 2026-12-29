import { describe, expect, it } from 'vitest';
import { linkKind } from './linkKind';

describe('linkKind', () => {
  it.each([
    ['https://forms.gle/abc', 'form'],
    ['https://docs.google.com/forms/d/1', 'form'],
    ['https://docs.google.com/document/d/1', 'document'],
    ['https://www.esn.org/files/Statutes.PDF', 'document'],
    ['https://drive.google.com/drive/folders/1', 'folder'],
    ['https://esn-org.zoom.us/j/1', 'meeting'],
    ['https://www.youtube.com/watch?v=1', 'video'],
    ['https://chat.whatsapp.com/1', 'chat'],
    ['https://www.google.com/maps/place/Lisbon', 'map'],
    ['https://wiki.esn.org/', 'wiki'],
    ['https://esn.org/about', 'website'],
    // Only the place counts, and not what somebody named the page.
    ['https://esn.org/youtube.com', 'website'],
  ])('%s is a %s', (address, kind) => {
    expect(linkKind(address)).toBe(kind);
  });
});
