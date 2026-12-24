import { Check } from 'lucide-react';
import type { Counts } from '../domain/stats';
import { ratingNames, RATINGS, type Rating } from '../domain/types';
import { RatingBar } from './RatingBar';

const rated = (counts: Counts) => RATINGS.reduce((sum, r) => sum + counts[r], 0);

/** Just the bar, with the numbers for screen readers. */
export function LevelBar({ counts, total }: { counts: Counts; total: number }) {
  const parts = RATINGS.filter((r) => counts[r] > 0).map((r) => `${ratingNames[r]} ${counts[r]}`);
  const rest = total - rated(counts);
  if (rest > 0) parts.push(`未測驗 ${rest}`);
  return (
    <span className="level-bar">
      <RatingBar counts={counts} total={total} />
      <span className="visually-hidden">熟悉度：{parts.join('、')}</span>
    </span>
  );
}

/** 0 stands for words that were never rated. */
export type LevelChoice = Rating | 0;

interface LevelFilterProps {
  counts: Counts;
  total: number;
  /** none chosen means no filter */
  chosen: readonly LevelChoice[];
  onChange: (chosen: LevelChoice[]) => void;
}

/** The bar with its numbers written out; pressing a number filters by that level. */
export function LevelFilter({ counts, total, chosen, onChange }: LevelFilterProps) {
  return (
    <div className="level-filter">
      <RatingBar counts={counts} total={total} />
      <div className="level-picks" role="group" aria-label="依熟悉度篩選">
        {([...RATINGS, 0] as LevelChoice[]).map((level) => {
          const on = chosen.includes(level);
          return (
            <label key={level} className={level ? `level-pick level-${level}` : 'level-pick'}>
              <input
                type="checkbox"
                className="visually-hidden"
                checked={on}
                onChange={() =>
                  onChange(on ? chosen.filter((l) => l !== level) : [...chosen, level])
                }
              />
              {on ? (
                <Check aria-hidden="true" />
              ) : (
                <span className="level-dot" aria-hidden="true" />
              )}
              {level ? ratingNames[level] : '未測驗'}{' '}
              {level ? counts[level] : total - rated(counts)}
            </label>
          );
        })}
      </div>
    </div>
  );
}
