import { expect, test } from 'vitest';
import { shuffle } from './shuffle';
import { cardsWithRatings, compareRounds, countRatings, percent, type Ratings } from './stats';
import type { Rating } from './types';
import { dedupe, wordKey } from './words';

const ratings = (entries: Record<string, Rating>): Ratings => new Map(Object.entries(entries));

test('shuffling keeps every card exactly once and leaves the input alone', () => {
  const cards = Array.from({ length: 3000 }, (_, i) => i);
  const mixed = shuffle(cards);
  expect(mixed).not.toEqual(cards);
  expect([...mixed].sort((a, b) => a - b)).toEqual(cards);
  expect(cards[0]).toBe(0);
});

test('every order is about equally likely', () => {
  const seen = new Map<string, number>();
  for (let i = 0; i < 6000; i++) {
    const key = shuffle(['a', 'b', 'c']).join('');
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  expect(seen.size).toBe(6);
  for (const count of seen.values()) expect(Math.abs(count - 1000)).toBeLessThan(200);
});

test('accents make different words, but the encoding of an accent does not', () => {
  expect(wordKey('es', { zh: '爸爸', term: 'papa' })).not.toBe(
    wordKey('es', { zh: '爸爸', term: 'papá' }),
  );
  expect(wordKey('es', { zh: '咖啡', term: 'caf\u00e9' })).toBe(
    wordKey('es', { zh: '咖啡', term: ' Cafe\u0301 ' }),
  );
});

test('only words that match in language, Chinese, term, and reading are merged', () => {
  const word = { zh: '今天', term: '今日', reading: 'きょう' };
  const cards = [
    { id: 1, lang: 'ja', ...word },
    { id: 2, lang: 'ja', ...word },
    { id: 3, lang: 'ja', ...word, reading: 'こんにち' },
    { id: 4, lang: 'ko', ...word },
    { id: 5, lang: 'ja', ...word, zh: '今日' },
  ];
  expect(dedupe(cards, (c) => c.lang).map((c) => c.id)).toEqual([1, 3, 4, 5]);
});

test('counts and picks by level', () => {
  const round = ratings({ a: 1, b: 2, c: 1, d: 4 });
  expect(countRatings(round.values())).toEqual({ 1: 2, 2: 1, 3: 0, 4: 1 });
  expect(cardsWithRatings(round, [1, 2])).toEqual(['a', 'b', 'c']);
  expect(percent(0, 0)).toBe(0);
});

test('rounds are compared only on cards rated in both', () => {
  const result = compareRounds(
    ratings({ a: 1, b: 3, c: 2, gone: 1 }),
    ratings({ a: 3, b: 2, c: 2 }),
  );
  expect(result).toEqual({
    common: 3,
    improved: 1,
    declined: 1,
    change: { 1: -1, 2: 1, 3: 0, 4: 0 },
  });
});
