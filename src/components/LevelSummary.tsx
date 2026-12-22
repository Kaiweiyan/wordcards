import type { Counts } from '../domain/stats';
import { ratingNames, RATINGS } from '../domain/types';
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

/** The bar with its numbers written out. */
export function LevelSummary({ counts, total }: { counts: Counts; total: number }) {
  return (
    <div className="level-summary">
      <RatingBar counts={counts} total={total} />
      <ul aria-label="熟悉度">
        {RATINGS.map((r) => (
          <li key={r} className={`level-${r}`}>
            <span className="level-dot" aria-hidden="true" />
            {ratingNames[r]} <strong>{counts[r]}</strong>
          </li>
        ))}
        <li>
          <span className="level-dot" aria-hidden="true" />
          未測驗 <strong>{total - rated(counts)}</strong>
        </li>
      </ul>
    </div>
  );
}
