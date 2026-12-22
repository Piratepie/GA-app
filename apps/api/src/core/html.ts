import sanitizeHtml from 'sanitize-html';

const IMAGE_PATH = /^\/api\/v1\/media\/images\/[\w-]+(\?thumb=true)?$/;

/**
 * Cleans rich text before it is stored. Only the formatting of our own editor is kept, and images
 * only from this instance, so that opening a page never contacts a third party.
 */
export function sanitizeRichText(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      ...['h1', 'h2', 'h3', 'h4', 'p', 'br', 'hr', 'blockquote', 'pre', 'code'],
      ...['strong', 'b', 'em', 'i', 'u', 's', 'a', 'img'],
      ...['ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt'],
      ol: ['start'],
      th: ['colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }),
    },
    exclusiveFilter: (frame) => frame.tag === 'img' && !IMAGE_PATH.test(frame.attribs.src ?? ''),
  }).trim();
}

/** Plain text as paragraphs, safe to use as rich text. */
export function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${sanitizeHtml(part, ESCAPE_ALL).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

const ESCAPE_ALL: sanitizeHtml.IOptions = {
  allowedTags: [],
  disallowedTagsMode: 'recursiveEscape',
};
