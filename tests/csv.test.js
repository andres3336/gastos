import { describe, expect, test } from 'bun:test';
import { parseCSV } from '../lib/csv.js';

describe('parseCSV', () => {
  test('parses plain rows', () => {
    expect(parseCSV('a,b,c\n1,2,3')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  test('handles quoted fields with commas', () => {
    const rows = parseCSV('Categoria,Monto\nExtras,"6,000"');
    expect(rows[1][1]).toBe('6,000');
  });

  test('handles escaped quotes', () => {
    expect(parseCSV('a,"say ""hi"""')[0]).toEqual(['a', 'say "hi"']);
  });

  test('handles CRLF and a trailing row without newline', () => {
    const rows = parseCSV('a,b\r\n1,2\r\n3,4');
    expect(rows).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ]);
  });

  test('strips a UTF-8 BOM', () => {
    const rows = parseCSV('\uFEFFa,b\n1,2');
    expect(rows[0]).toEqual(['a', 'b']);
  });

  test('keeps empty fields', () => {
    expect(parseCSV('a,,c')[0]).toEqual(['a', '', 'c']);
  });
});
