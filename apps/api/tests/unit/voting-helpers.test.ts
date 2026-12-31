import { describe, expect, it } from 'vitest';
import { FixedWindowLimiter } from '../../src/core/rate-limit.js';
import { buildXlsx, parseCsv, parseXlsx } from '../../src/core/spreadsheet.js';
import {
  createQrSecret,
  issueQrCode,
  verifyCheckIn,
} from '../../src/features/voting/roll-call-qr.js';
import {
  buildVoterRollTemplate,
  parseVoterRollFile,
} from '../../src/features/voting/voter-roll.js';

describe('roll call check-in', () => {
  const secret = createQrSecret();
  const start = new Date('2027-05-01T10:00:00Z');
  const at = (seconds: number) => new Date(start.getTime() + seconds * 1000);
  const onScreen = (seconds: number) => issueQrCode(secret, 'session', at(seconds));
  const { token, number, expiresAt } = onScreen(0);
  const checkIn = (typed: string, seconds: number) =>
    verifyCheckIn(secret, 'session', { token, number: typed }, at(seconds));

  it('changes the code and the number every 10 seconds', () => {
    expect(expiresAt).toEqual(at(10));
    expect(onScreen(9).token).toBe(token);
    expect(onScreen(10).token).not.toBe(token);
    expect(onScreen(10).number).not.toBe(number);
    expect(number).toMatch(/^\d{4}$/);
  });

  it('never accepts the number from the same picture as the QR code', () => {
    expect(checkIn(number, 1)).toBe('CHECK_IN_NUMBER_TOO_EARLY');
    expect(checkIn(number, 11)).toBe('CHECK_IN_NUMBER_TOO_EARLY');
  });

  it('accepts a later number while it is on the screen and 5 seconds after', () => {
    expect(checkIn(onScreen(10).number, 9)).toBe('WRONG_CHECK_IN_NUMBER');
    expect(checkIn(onScreen(10).number, 10)).toBe('OK');
    expect(checkIn(onScreen(10).number, 24)).toBe('OK');
    expect(checkIn(onScreen(10).number, 25)).toBe('WRONG_CHECK_IN_NUMBER');
  });

  it('asks to scan again when the QR code is too old', () => {
    expect(checkIn(onScreen(29).number, 29)).toBe('OK');
    expect(checkIn(onScreen(30).number, 30)).toBe('INVALID_QR_TOKEN');
  });

  it('rejects a QR code of another roll call, another secret or with a changed time', () => {
    const next = onScreen(10).number;
    const verify = (key: string, id: string, qr: string) =>
      verifyCheckIn(key, id, { token: qr, number: next }, at(10));
    const [window, signature] = token.split('.');
    expect(verify(secret, 'other', token)).toBe('INVALID_QR_TOKEN');
    expect(verify(createQrSecret(), 'session', token)).toBe('INVALID_QR_TOKEN');
    expect(verify(secret, 'session', `${Number(window) - 1}.${signature}`)).toBe(
      'INVALID_QR_TOKEN',
    );
    expect(verify(secret, 'session', 'garbage')).toBe('INVALID_QR_TOKEN');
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
      { name: 'Voters', header, rows: [['NL', 'ESN Netherlands', 5, '', 'Nora.D', '', 'no']] },
    ]);
    expect((await parseVoterRollFile(file, 'roll.xlsx')).voters).toEqual([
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

  const weightsIn = async (content: string) =>
    (await parseVoterRollFile(Buffer.from(content), 'roll.csv')).voters.map((seat) => seat.weight);

  it.each([
    ['percentages', 'Voter Identifier;Name;Weight %\nA;A;50%\nB;B;37,5%\nC;C;12,5%\n', [4, 3, 1]],
    ['numbers without a sign', 'voterIdentifier,label,weightPercentage\nA,A,60\nB,B,40\n', [3, 2]],
    ['parts of one', 'voterIdentifier,label,weightPercentage\nA,A,0.6\nB,B,0.4\n', [3, 2]],
    [
      'rounded percentages',
      'voterIdentifier,label,weightPercentage\nA,A,33.333\nB,B,33.333\nC,C,33.333\n',
      [1, 1, 1],
    ],
    [
      'both columns when they agree',
      'voterIdentifier,label,weight,weightPercentage\nA,A,20,66.667%\nB,B,10,33.333%\n',
      [20, 10],
    ],
  ])('takes the weights from %s', async (_case, content, weights) => {
    expect(await weightsIn(content)).toEqual(weights);
  });

  it('reads cells that Excel shows as a percentage', async () => {
    const share = (result: number) => ({ formula: '1', result });
    const header = ['voterIdentifier', 'label', 'weightPercentage'];
    const rows = [
      ['A', 'A', share(0.07)],
      ['B', 'B', share(0.93)],
    ];
    const { voters } = await parseVoterRollFile(
      await buildXlsx([{ name: 'Voters', header, rows }]),
      'roll.xlsx',
    );
    expect(voters.map((seat) => seat.weight)).toEqual([7, 93]);
  });

  it.each([
    [
      'percentages that are not 100% together',
      'voterIdentifier,label,weightPercentage\nA,A,50%\nB,B,40%\n',
      'roll.csv',
    ],
    [
      'a seat without a percentage',
      'voterIdentifier,label,weightPercentage\nA,A,100%\nB,B,\n',
      'roll.csv',
    ],
    [
      'a percentage that says something else',
      'voterIdentifier,label,weight,weightPercentage\nA,A,1,90%\nB,B,1,10%\n',
      'roll.csv',
    ],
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
