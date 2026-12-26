import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findProblems } from './check-docs.mjs';

/** A small repository in which everything is right, plus a page with the given text. */
function problemsOf(page, { settings = '| `PORT` |' } = {}) {
  const files = {
    'README.md': '# Try it & see\n\n```bash\n# Not a heading\n```\n',
    'docs/page.md': page,
    'docs/environment-variables.md': settings,
    'apps/api/src/env.ts': 'const Env = z.object({\n  PORT: z.number(),\n});\n',
    'apps/api/src/votes.ts': 'export function countVotes() {}\n',
    'apps/web/src/locales/en/translation.json': '{"tabs":{"a":"Configurations","b":"Privacy"}}',
  };
  return findProblems(new Map(Object.entries(files))).map(({ line, problem }) => [line, problem]);
}

test('accepts what exists', () => {
  const page = `
[link](../README.md#try-it--see), [folder](../apps/api), [other site](https://example.org/x.md)
\`countVotes()\`, \`src/votes.ts\`, \`./votes.ts\`, \`a plain example\`, **Configurations > Privacy**
\`\`\`ts
const inAnExample = '\`goneFunction\`';
\`\`\`
`;
  assert.deepEqual(problemsOf(page), []);
});

test('finds a link that leads nowhere', () => {
  assert.deepEqual(problemsOf('\n[a](./gone.md)'), [[2, 'the link to ./gone.md leads nowhere']]);
  assert.deepEqual(problemsOf('[a](../README.md#not-a-heading)'), [
    [1, 'README.md has no heading #not-a-heading'],
  ]);
});

test('finds files and code that are gone', () => {
  assert.deepEqual(problemsOf('`gone.ts` and `goneFunction()`'), [
    [1, 'there is no file gone.ts'],
    [1, 'goneFunction() is not in the code'],
  ]);
});

test('finds a place in the app that has another name now', () => {
  assert.deepEqual(problemsOf('Open **Configurations > Modules**.'), [
    [1, 'the app shows no "Modules" (in Configurations > Modules)'],
  ]);
});

test('finds a setting of the server that nobody described', () => {
  assert.deepEqual(problemsOf('', { settings: '' }), [[1, 'PORT is not described']]);
});
