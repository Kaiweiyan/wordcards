import { isRating } from '../domain/stats';
import type { Rating } from '../domain/types';
import { db } from './db';
import { putRecords } from './records';

const REVIEW_LEVELS = 'reviewLevels';

/** The levels picked last time for the next round; 不熟 until someone changes it. */
export async function getReviewLevels(): Promise<Rating[]> {
  const value = (await db.setting.get(REVIEW_LEVELS))?.value;
  return Array.isArray(value) ? value.filter(isRating) : [1];
}

export const setReviewLevels = (levels: Rating[]) =>
  putRecords('setting', [{ id: REVIEW_LEVELS, value: levels }]);
