import { expect, test } from 'vitest';
import { decodeUtf8, parseTable, readImport } from './csv';

const es = { lang: 'es', showReading: false };
const ja = { lang: 'ja', showReading: true };

test('reads quotes, blank lines, and every kind of line break', () => {
  const text = '\uFEFF一,"a, ""b"""\r\n\r\n二,"x\ny",提示\r三,c';
  expect(parseTable(text)).toEqual([
    { line: 1, cells: ['一', 'a, "b"'] },
    { line: 3, cells: ['二', 'x\ny', '提示'] },
    { line: 5, cells: ['三', 'c'] },
  ]);
});

test('text copied from Excel is split on tabs, so commas stay in the cell', () => {
  expect(readImport('馬鈴薯\tla papa, la patata\t拉丁美洲', es, [])[0].word).toEqual({
    zh: '馬鈴薯',
    term: 'la papa, la patata',
    hint: '拉丁美洲',
  });
});

test('the third column is the reading only when the deck uses readings', () => {
  expect(readImport('圖書館,図書館,としょかん,借書', ja, [])[0].word).toEqual({
    zh: '圖書館',
    term: '図書館',
    reading: 'としょかん',
    hint: '借書',
  });
  expect(readImport('桌子,la mesa,家具', es, [])[0].word?.hint).toBe('家具');
});

test('marks bad rows and duplicates, and skips a header row', () => {
  const text =
    '中文,單字,提示\n桌子,la mesa\n椅子\n,la silla\n桌子,La Mesa ,別的提示\n貓,el gato\n狗,a,b,c';
  const rows = readImport(text, es, [{ zh: '貓', term: 'el gato' }]);
  expect(rows.map((r) => [r.line, r.error ?? (r.duplicate ? 'dup' : 'ok')])).toEqual([
    [2, 'ok'],
    [3, '缺少單字'],
    [4, '缺少中文'],
    [5, 'dup'],
    [6, 'dup'],
    [7, '最多 3 欄，內容有逗號時請用引號包住'],
  ]);
});

test('files that are not UTF-8 are refused', () => {
  const big5 = new Uint8Array([0xa4, 0xa4, 0xa4, 0xe5]);
  expect(() => decodeUtf8(big5.buffer)).toThrow();
  expect(decodeUtf8(new TextEncoder().encode('\uFEFFñá').buffer as ArrayBuffer)).toBe('ñá');
});
