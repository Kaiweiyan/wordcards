import type { CSSProperties } from 'react';
import { RATINGS } from '../domain/types';
import type { Counts } from '../domain/stats';

/** Coloured by level; `total` leaves room for cards that are not rated yet. */
export function RatingBar({ counts, total }: { counts: Counts; total: number }) {
  return (
    <div className="rating-bar" aria-hidden="true">
      {RATINGS.filter((r) => counts[r] > 0).map((r) => (
        <span
          key={r}
          className={`level-${r}`}
          style={{ '--share': counts[r] / total } as CSSProperties}
        />
      ))}
    </div>
  );
}
