import Handlebars from 'handlebars';
import mjml2html from 'mjml';
import { badRequest } from '../errors.js';

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  nbsp: ' ',
  '#x27': "'",
  '#39': "'",
  '#x60': '`',
  '#x3d': '=',
};

function decodeHtmlEntities(text: string): string {
  return text.replace(
    /&(#?\w+);/g,
    (match, name: string) => HTML_ENTITIES[name.toLowerCase()] ?? match,
  );
}

/** Plain-text alternative. Links keep their address, otherwise text-only readers cannot follow them. */
function htmlToText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<(style|script|title)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<a\s[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '$2: $1 ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeEmailSubject(raw: string): string {
  let out = '';
  let prevWasSpace = false;
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    const isForbidden = code <= 0x1f || code === 0x7f || code === 0x2028 || code === 0x2029;
    if (isForbidden) {
      if (!prevWasSpace) {
        out += ' ';
        prevWasSpace = true;
      }
    } else {
      out += raw[i] ?? '';
      prevWasSpace = false;
    }
  }
  return out.trim();
}

function redactServerPath(message: string): string {
  const cwd = process.cwd();
  if (!cwd) return message;
  return message.split(cwd).join('<template>');
}

export async function renderEmailTemplate(
  subjectTemplate: string,
  bodyMjmlTemplate: string,
  variables: Record<string, string>,
  opts: { strict?: boolean } = {},
): Promise<RenderedEmail> {
  let renderedSubject: string;
  let interpolatedMjml: string;

  try {
    const compileSubject = Handlebars.compile(subjectTemplate, { noEscape: true });
    // Prevent email header injection by stripping CR/LF, ASCII controls, and Unicode line separators
    renderedSubject = sanitizeEmailSubject(compileSubject(variables));

    const compileBody = Handlebars.compile(bodyMjmlTemplate);
    interpolatedMjml = compileBody(variables);
  } catch (err) {
    throw badRequest(
      'INVALID_EMAIL_TEMPLATE',
      err instanceof Error
        ? `Invalid Handlebars template syntax: ${redactServerPath(err.message)}`
        : 'Invalid template syntax',
    );
  }

  let compiled: Awaited<ReturnType<typeof mjml2html>>;
  try {
    compiled = await mjml2html(interpolatedMjml, {
      validationLevel: opts.strict ? 'strict' : 'soft',
      ignoreIncludes: true,
      // Without this MJML loads Lato from Google, which then sees who opens an email.
      fonts: {},
    });
  } catch (err) {
    throw badRequest(
      'INVALID_EMAIL_TEMPLATE',
      err instanceof Error
        ? `Invalid MJML template syntax: ${redactServerPath(err.message)}`
        : 'Invalid MJML syntax',
    );
  }

  if (opts.strict && compiled.errors.length > 0) {
    throw badRequest(
      'INVALID_EMAIL_TEMPLATE',
      'Invalid MJML template syntax',
      compiled.errors.map((e) => ({
        line: e.line,
        tagName: e.tagName,
        message: redactServerPath(e.message),
      })),
    );
  }

  return {
    subject: renderedSubject,
    html: compiled.html,
    text: htmlToText(compiled.html),
  };
}
