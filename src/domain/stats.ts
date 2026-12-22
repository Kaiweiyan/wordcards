import { RATINGS, type Rating } from './types';

/** cardId → rating */
export type Ratings = ReadonlyMap<string, Rating>;
export type Counts = Record<Rating, number>;

export function countRatings(ratings: Iterable<Rating>): Counts {
  const counts: Counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const rating of ratings) counts[rating]++;
  return counts;
}

export const percent = (part: number, total: number) =>
  total === 0 ? 0 : Math.round((part / total) * 100);

export const cardsWithRatings = (ratings: Ratings, levels: readonly Rating[]): string[] =>
  [...ratings].filter(([, rating]) => levels.includes(rating)).map(([cardId]) => cardId);

export interface Comparison {
  /** cards rated in both rounds; nothing else is compared */
  common: number;
  improved: number;
  declined: number;
  /** per level: how many of the common cards moved in or out */
  change: Counts;
}

export function compareRounds(previous: Ratings, current: Ratings): Comparison {
  const result: Comparison = {
    common: 0,
    improved: 0,
    declined: 0,
    change: { 1: 0, 2: 0, 3: 0, 4: 0 },
  };
  for (const [cardId, now] of current) {
    const before = previous.get(cardId);
    if (before === undefined) continue;
    result.common++;
    if (now > before) result.improved++;
    if (now < before) result.declined++;
    result.change[now]++;
    result.change[before]--;
  }
  return result;
}

export const isRating = (value: unknown): value is Rating => RATINGS.includes(value as Rating);
