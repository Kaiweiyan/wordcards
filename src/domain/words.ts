/** For comparing and searching: same letters however they are encoded, ignoring case and edges. */
export const normalize = (text: string) => text.normalize('NFC').trim().toLowerCase();

export interface WordFields {
  zh: string;
  term: string;
  reading?: string;
}

/** Two words with the same key are the same card (spec: 測驗規則). */
export const wordKey = (lang: string, word: WordFields) =>
  JSON.stringify([lang, ...[word.zh, word.term, word.reading ?? ''].map(normalize)]);

/** Keeps the first card of each group of identical words. */
export function dedupe<T extends WordFields>(cards: T[], langOf: (card: T) => string): T[] {
  const seen = new Set<string>();
  return cards.filter((card) => {
    const key = wordKey(langOf(card), card);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
