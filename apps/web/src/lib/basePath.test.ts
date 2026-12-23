import { describe, expect, it } from 'vitest';
import { apiUrl, IS_REHEARSAL, withBasePath, withoutBasePath } from './basePath';

const stored = '{"content":"<img src=\\"/api/v1/media/images/a1\\">","url":"/topics/1"}';
const shown = '{"content":"<img src=\\"/rehearsal/api/v1/media/images/a1\\">","url":"/topics/1"}';

describe('basePath', () => {
  it('leaves everything as it is outside a rehearsal', () => {
    expect(IS_REHEARSAL).toBe(false);
    expect(apiUrl('/topics')).toBe('/api/v1/topics');
    expect(withBasePath(stored)).toBe(stored);
    expect(withoutBasePath(stored)).toBe(stored);
  });

  it('shows images of the practice GA, and stores them without the base path', () => {
    expect(withBasePath(stored, '/rehearsal')).toBe(shown);
    expect(withoutBasePath(shown, '/rehearsal')).toBe(stored);
  });
});
