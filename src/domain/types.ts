/** 1 不熟, 2 模糊, 3 知道, 4 很熟 */
export type Rating = 1 | 2 | 3 | 4;

export const RATINGS: Rating[] = [1, 2, 3, 4];

export const ratingNames: Record<Rating, string> = { 1: '不熟', 2: '模糊', 3: '知道', 4: '很熟' };
