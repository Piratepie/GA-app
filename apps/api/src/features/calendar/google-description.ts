import { sanitizeRichText } from '../../core/html.js';

const MAX_LENGTH = 20_000;

/** Google puts the way to join a video call between two of these lines. */
const SEPARATOR = /^-::[~:]+-$/gm;

/** What the editor of Google Calendar and copied text can have in it. */
const TAGS =
  'a|b|blockquote|br|div|em|font|h[1-6]|hr|html-blob|i|iframe|img|li|ol|p|s|script|span|strong|style|table|tbody|td|th|thead|tr|u|ul';
const NOT_A_TAG = new RegExp(`<(?!/?(?:${TAGS})(?=[\\s/>]))`, 'gi');

/**
 * The description of a Google event as safe HTML. Google sends plain text, HTML or a mix, and also
 * plain text such as `Paula <paula@example.org>`.
 */
export function toDescription(text: string): string {
  const cleaned = text.slice(0, MAX_LENGTH).replace(SEPARATOR, '').trim();
  return sanitizeRichText(cleaned.replace(NOT_A_TAG, '&lt;').replace(/\r?\n/g, '<br />'));
}
