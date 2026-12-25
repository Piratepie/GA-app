import { describe, expect, it } from 'vitest';
import { buildXlsx, parseXlsx, sanitizeSpreadsheetCell } from '../../src/core/spreadsheet.js';

describe('spreadsheet formula injection neutralization', () => {
  it('prefixes strings starting with =, +, -, @, tab, or CR with a single quote', () => {
    const payloads = [
      "=cmd|' /C calc'!A0",
      '=HYPERLINK("https://evil.example","click")',
      '+1+1',
      '-2+3',
      '@SUM(A1:A2)',
      '\t=1+1',
      '\r=1+1',
    ];

    for (const payload of payloads) {
      expect(sanitizeSpreadsheetCell(payload)).toBe(`'${payload}`);
    }
  });

  it('leaves safe strings, negative numbers, booleans, dates, and null untouched', () => {
    const date = new Date('2026-04-01T12:00:00Z');
    expect(sanitizeSpreadsheetCell('Normal text')).toBe('Normal text');
    expect(sanitizeSpreadsheetCell('')).toBe('');
    expect(sanitizeSpreadsheetCell('email@esn.org')).toBe('email@esn.org');
    expect(sanitizeSpreadsheetCell('a = b')).toBe('a = b');
    expect(sanitizeSpreadsheetCell(-42)).toBe(-42);
    expect(sanitizeSpreadsheetCell(true)).toBe(true);
    expect(sanitizeSpreadsheetCell(date)).toBe(date);
    expect(sanitizeSpreadsheetCell(null)).toBeNull();
  });

  it('neutralizes formula cells in buildXlsx exports while preserving normal values', async () => {
    const buffer = await buildXlsx([
      {
        name: 'Export',
        header: ['Author', '=Header'],
        rows: [
          ['Alice', '=1+1'],
          ['Bob', '+2+2'],
          ['Carol', '-3+3'],
          ['Dave', '@SUM(A1:A2)'],
          ['Eve', '\t=cmd'],
          ['Frank', '\r=cmd'],
          ['Grace', -10],
          ['Heidi', 'Normal answer'],
        ],
      },
    ]);

    const rows = await parseXlsx(buffer);
    expect(rows[0]).toEqual(['Author', "'=Header"]);
    expect(rows[1]).toEqual(['Alice', "'=1+1"]);
    expect(rows[2]).toEqual(['Bob', "'+2+2"]);
    expect(rows[3]).toEqual(['Carol', "'-3+3"]);
    expect(rows[4]).toEqual(['Dave', "'@SUM(A1:A2)"]);
    expect(rows[5]).toEqual(['Eve', "'\t=cmd"]);
    // XML 1.0 normalizes CR to LF on readback; the leading single quote is preserved.
    expect(rows[6]).toEqual(['Frank', "'\n=cmd"]);
    expect(rows[7]).toEqual(['Grace', '-10']);
    expect(rows[8]).toEqual(['Heidi', 'Normal answer']);
  });
});
