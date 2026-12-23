import { describe, expect, it } from 'vitest';
import { toStreamPlayer } from './player.js';

const ID = 'aB3_-xyz789';

describe('toStreamPlayer', () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}&t=5s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://youtube.com/live/${ID}?feature=share`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
  ])('plays %s without the cookies of YouTube', (address) => {
    const player = toStreamPlayer(address);
    expect(player?.provider).toBe('YouTube');
    expect(player?.src.startsWith(`https://www.youtube-nocookie.com/embed/${ID}?`)).toBe(true);
  });

  it('plays Vimeo without tracking, and keeps the hash of an unlisted video', () => {
    const listed = 'https://player.vimeo.com/video/123456?autoplay=1&playsinline=1&dnt=1';
    expect(toStreamPlayer('https://vimeo.com/123456')?.src).toBe(listed);
    for (const address of [
      'https://vimeo.com/123456/8a65b2a98f',
      'https://player.vimeo.com/video/123456?h=8a65b2a98f',
    ]) {
      expect(toStreamPlayer(address)?.src).toBe(`${listed}&h=8a65b2a98f`);
    }
  });

  it.each([
    'https://zoom.us/j/123456789',
    'https://www.youtube.com/@esnint/live',
    'https://www.youtube.com/watch',
    'https://vimeo.com/event/123456',
    'https://youtube.com.example.org/watch?v=aB3_-xyz789',
    'https://example.org/?x=https://youtu.be/aB3_-xyz789',
    'not an address',
  ])('does not play %s inside the app', (address) => {
    expect(toStreamPlayer(address)).toBeNull();
  });
});
