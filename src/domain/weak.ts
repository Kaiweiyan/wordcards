import type { Rating } from './types';

/** Only the latest ratings count, so a word leaves the list once it goes well. */
export const WEAK_RECENT = 10;
export const WEAK_MIN = 2;

/** Takes ratings oldest first. */
export function countWeak(ratings: Rating[]): { weak: number; recent: number } {
  const recent = ratings.slice(-WEAK_RECENT);
  return { weak: recent.filter((r) => r <= 2).length, recent: recent.length };
}
