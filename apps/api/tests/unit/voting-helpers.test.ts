import { describe, expect, it } from 'vitest';
import { FixedWindowLimiter } from '../../src/core/rate-limit.js';
import { buildXlsx, parseCsv, parseXlsx } from '../../src/core/spreadsheet.js';
import {
  createQrSecret,
  issueQrToken,
  verifyQrToken,
} from '../../src/features/voting/roll-call-qr.js';
import {
  buildVoterRollTemplate,
  parseVoterRollFile,
} from '../../src/features/voting/voter-roll.js';

describe('roll call QR token', () => {
  const secret = createQrSecret();
  const now = new Date('2027-05-01T10:00:15Z');
  const later = (seconds: number) => new Date(now.getTime() + seconds * 1000);
  const { token, expiresAt } = issueQrToken(secret, 'session', now);

  it('rotates every 30 seconds and tolerates one neighbouring window', () => {
    expect(expiresAt.toISOString()).toBe('2027-05-01T10:00:30.000Z');
    expect(issueQrToken(secret, 'session', later(15)).token).not.toBe(token);
    expect(verifyQrToken(secret, 'session', token, now)).toBe(true);
    expect(verifyQrToken(secret, 'session', token, later(30))).toBe(true);
    expect(verifyQrToken(secret, 'session', token, later(60))).toBe(false);
  });

  it('rejects tokens of another session, another secret or with a moved window', () => {
    const [window, signature] = token.split('.');
    expect(verifyQrToken(secret, 'other', token, now)).toBe(false);
    expect(verifyQrToken(createQrSecret(), 'session', token, now)).toBe(false);
    expect(verifyQrToken(secret, 'session', `${Number(window) + 1}.${signature}`, now)).toBe(false);
    expect(verifyQrToken(secret, 'session', 'garbage', now)).toBe(false);
  });
});

describe('FixedWindowLimiter', () => {
  it('blocks after the limit, per key, until the window ends', () => {
    const limiter = new FixedWindowLimiter(2, 1000);
    expect([limiter.hit('a', 0), limiter.hit('a', 1), limiter.hit('a', 2)]).toEqual([
      true,
      true,
      false,
    ]);
    expect(limiter.hit('b', 2)).toBe(true);
    expect(limiter.hit('a', 1000)).toBe(true);
  });
});

describe('spreadsheets', () => {
  it('parses quotes, line breaks in cells, a BOM and semicolon separators', () => {
    expect(parseCsv('\uFEFFa;b\r\n"x;1";"say ""hi""\nthere"\r\n\r\n')).toEqual([
      ['a', 'b'],
      ['x;1', 'say "hi"\nthere'],
    ]);
  });

  it('reads back what it writes, and accepts sheet names Excel would refuse', async () => {
    const file = await buildXlsx([
      { name: 'Budget: 2027/2028?', header: ['Name', 'Votes'], rows: [['ESN Łódź', 3]] },
    ]);
    expect(await parseXlsx(file)).toEqual([
      ['Name', 'Votes'],
      ['ESN Łódź', '3'],
    ]);
  });
});

describe('voter roll file', () => {
  it('reads a filled-in template', async () => {
    const [header = []] = await parseXlsx(await buildVoterRollTemplate());
    const file = await buildXlsx([
      { name: 'Voters', header, rows: [['NL', 'ESN Netherlands', 5, 'Nora.D', '', 'no']] },
    ]);
    expect(await parseVoterRollFile(file, 'roll.xlsx')).toEqual([
      {
        voterIdentifier: 'NL',
        label: 'ESN Netherlands',
        weight: 5,
        holderUserId: 'nora.d',
        holderEmail: null,
        isGuest: false,
      },
    ]);
  });

  it.each([
    ['an empty file', '', 'roll.csv'],
    ['a missing column', 'label\nX\n', 'roll.csv'],
    ['only a header', 'voterIdentifier,label\n', 'roll.csv'],
    ['a fractional weight', 'voterIdentifier,label,weight\nA,A,1.5\n', 'roll.csv'],
    ['a file that is not a workbook', 'nope', 'roll.xlsx'],
  ])('refuses %s', async (_case, content, name) => {
    await expect(parseVoterRollFile(Buffer.from(content), name)).rejects.toMatchObject({
      code: 'INVALID_FILE',
    });
  });
});
