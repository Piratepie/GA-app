// Finds what the documentation names but the repository no longer has. Run it with: pnpm lint:docs
//
// It checks links, the files and code that stand between `backticks`, the places in the app that
// are written as **Configurations > Privacy**, and that every setting of the server is described.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const SETTINGS_PAGE = 'docs/environment-variables.md';
const SETTINGS_CODE = 'apps/api/src/env.ts';
const TRANSLATIONS = 'apps/web/src/locales/en/translation.json';

const FILE_NAME = /^[\w@./-]+\.(ts|tsx|js|mjs|cjs|json|yml|sh|sql|md|webmanifest)$/;
// camelCase, PascalCase, snake_case and CONSTANT_CASE; one plain word can also be English
const CODE_NAME = /^(?=.*([a-z][A-Z]|[A-Za-z]_[A-Za-z]))[A-Za-z_]\w*(\(\))?$/;

/** The address GitHub gives to a heading. */
function toAnchor(heading) {
  return heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\- ]/gu, '')
    .replaceAll(' ', '-');
}

function withoutCodeBlocks(text) {
  return text.replace(/^( *)```[\s\S]*?^\1```/gm, (block) => block.replace(/[^\n]/g, ''));
}

function anchorsOf(text) {
  const headings = withoutCodeBlocks(text).matchAll(/^#+ (.*)$/gm);
  return new Set(Array.from(headings, ([, heading]) => toAnchor(heading)));
}

function checkLink(page, target, files) {
  if (/^(https?|mailto):/.test(target)) return null;
  const [file, anchor] = target.split('#');
  const linked = file ? path.posix.join(path.posix.dirname(page), file) : page;
  const isFolder = files.keys().some((name) => name.startsWith(`${linked.replace(/\/$/, '')}/`));
  if (!files.has(linked) && !isFolder) return `the link to ${target} leads nowhere`;
  if (anchor && linked.endsWith('.md') && !anchorsOf(files.get(linked)).has(anchor))
    return `${linked} has no heading #${anchor}`;
  return null;
}

function checkCode(name, files, code) {
  if (FILE_NAME.test(name)) {
    const file = name.replace(/^(\.\.?\/)+/, '');
    const exists = files.keys().some((known) => known === file || known.endsWith(`/${file}`));
    return exists ? null : `there is no file ${name}`;
  }
  if (!CODE_NAME.test(name) || code.includes(name.replace('()', ''))) return null;
  return `${name} is not in the code`;
}

function checkPlaceInApp(place, labels) {
  const missing = place.split(' > ').find((label) => !labels.has(label));
  return missing ? `the app shows no "${missing}" (in ${place})` : null;
}

function labelsIn(value) {
  return typeof value === 'string' ? [value] : Object.values(value).flatMap(labelsIn);
}

function findUndescribedSettings(files) {
  const settings = files.get(SETTINGS_CODE).matchAll(/^ +([A-Z][A-Z_]+):/gm);
  return Array.from(settings, ([, name]) => name)
    .filter((name) => !files.get(SETTINGS_PAGE).includes(`| \`${name}\``))
    .map((name) => ({ page: SETTINGS_PAGE, line: 1, problem: `${name} is not described` }));
}

/** `files` maps the path of each file in the repository to its text. */
export function findProblems(files) {
  const code = [...files]
    .flatMap(([name, text]) => (name.endsWith('.md') ? [] : [text]))
    .join('\n');
  const labels = new Set(labelsIn(JSON.parse(files.get(TRANSLATIONS))));
  const problems = findUndescribedSettings(files);

  for (const [page, fullText] of files) {
    if (!page.endsWith('.md')) continue;
    const text = withoutCodeBlocks(fullText);
    const check = (pattern, findProblem) => {
      for (const match of text.matchAll(pattern)) {
        const problem = findProblem(match[1]);
        const line = text.slice(0, match.index).split('\n').length;
        if (problem) problems.push({ page, line, problem });
      }
    };
    check(/\]\(([^)\s]+)\)/g, (target) => checkLink(page, target, files));
    check(/`([^`\n]+)`/g, (name) => checkCode(name, files, code));
    check(/\*\*(Configurations > [^*\n]+)\*\*/g, (place) => checkPlaceInApp(place, labels));
  }
  return problems;
}

function readRepository() {
  const listed = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    encoding: 'utf8',
  });
  return new Map(
    listed
      .trim()
      .split('\n')
      .filter((name) => existsSync(name)) // Git still lists a file that was just deleted
      .map((name) => [name, readFileSync(name, 'utf8')]),
  );
}

if (process.argv[1] === import.meta.filename) {
  const problems = findProblems(readRepository());
  for (const { page, line, problem } of problems) console.error(`${page}:${line} ${problem}`);
  if (problems.length > 0) process.exit(1);
  console.log('The documentation names nothing that is gone.');
}
