import { wordKey } from '../domain/words';

/** Splits CSV or text copied from a spreadsheet into rows of cells. `line` counts from 1. */
export function parseTable(text: string): { line: number; cells: string[] }[] {
  const source = text.replace(/^\uFEFF/, '');
  const separator = source.includes('\t') ? '\t' : ',';
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let rowLine = 1;

  const endCell = () => {
    cells.push(cell.trim());
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (cells.some((c) => c !== '')) rows.push({ line: rowLine, cells });
    cells = [];
  };

  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '\n' || (c === '\r' && source[i + 1] !== '\n')) line++;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (source[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && cell.trim() === '') {
      cell = '';
      quoted = true;
    } else if (c === separator) endCell();
    else if (c === '\n' || (c === '\r' && source[i + 1] !== '\n')) {
      endRow();
      rowLine = line;
    } else if (c !== '\r') cell += c;
  }
  endRow();
  return rows;
}

export interface ImportWord {
  zh: string;
  term: string;
  reading?: string;
  hint?: string;
}

export interface ImportRow {
  line: number;
  cells: string[];
  /** absent when the row cannot be read */
  word?: ImportWord;
  error?: string;
  /** already in the deck, or earlier in this import */
  duplicate: boolean;
}

export function readImport(
  text: string,
  deck: { lang: string; showReading: boolean },
  existing: { zh: string; term: string; reading?: string }[],
): ImportRow[] {
  const columns = deck.showReading ? 4 : 3;
  const seen = new Set(existing.map((word) => wordKey(deck.lang, word)));
  const rows = parseTable(text);
  if (rows[0]?.cells[0] === '中文' && rows[0].cells[1] === '單字') rows.shift();

  return rows.map(({ line, cells }) => {
    const row: ImportRow = { line, cells, duplicate: false };
    const [zh = '', term = ''] = cells;
    if (!zh || !term) return { ...row, error: zh ? '缺少單字' : '缺少中文' };
    if (cells.slice(columns).some((c) => c !== '')) {
      return { ...row, error: `最多 ${columns} 欄，內容有逗號時請用引號包住` };
    }
    const [reading, hint] = deck.showReading ? [cells[2], cells[3]] : [undefined, cells[2]];
    const word: ImportWord = { zh, term };
    if (reading) word.reading = reading;
    if (hint) word.hint = hint;
    const key = wordKey(deck.lang, word);
    const duplicate = seen.has(key);
    seen.add(key);
    return { ...row, word, duplicate };
  });
}

/** Reads a file as UTF-8; throws when it is something else, such as Big5 (spec: 批次匯入). */
export const decodeUtf8 = (bytes: ArrayBuffer) =>
  new TextDecoder('utf-8', { fatal: true }).decode(bytes);
