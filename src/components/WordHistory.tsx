import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type PointerEvent } from 'react';
import { getHistory, type RatedAt } from '../data/history';
import { ratingNames, RATINGS } from '../domain/types';

/** More would not fit a phone. */
const SHOWN = 20;

const timeFormat = new Intl.DateTimeFormat('zh-TW', { dateStyle: 'medium', timeStyle: 'short' });
const dayFormat = new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric' });
const dayKey = (time: number) => new Date(time).toDateString();

/** How the ratings of one word changed (spec: 單字歷程與常錯單字). */
export function WordHistory({ cardId }: { cardId: string }) {
  const all = useLiveQuery(async () => getHistory(cardId), [cardId]);
  return (
    <section className="history" aria-label="歷程">
      {all?.length === 0 && <p className="muted">還沒有測驗紀錄</p>}
      {all && all.length > 0 && (
        <>
          <Chart ratings={all.slice(-SHOWN)} />
          <details>
            <summary>
              全部紀錄（{all.length} 次{all.length > SHOWN && `，圖上是最近 ${SHOWN} 次`}）
            </summary>
            <ol className="history-list">
              {[...all].reverse().map((r) => (
                <li key={r.ratedAt}>
                  <span>{timeFormat.format(r.ratedAt)}</span>
                  <span className={`word-level level-${r.rating}`}>{ratingNames[r.rating]}</span>
                </li>
              ))}
            </ol>
          </details>
        </>
      )}
    </section>
  );
}

function Chart({ ratings }: { ratings: RatedAt[] }) {
  const [picked, setPicked] = useState<number>();
  const count = ratings.length;
  const shown = Math.min(picked ?? count - 1, count - 1);
  // Percentages of the plot. Ratings are evenly spaced, whatever the time between them.
  const x = (i: number) => ((i + 0.5) / count) * 100;
  const y = (rating: number) => ((4.5 - rating) / 4) * 100;

  const days: { start: number; count: number }[] = [];
  ratings.forEach((r, i) => {
    if (i > 0 && dayKey(r.ratedAt) === dayKey(ratings[i - 1].ratedAt)) days.at(-1)!.count++;
    else days.push({ start: i, count: 1 });
  });

  function pick(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - box.left) / box.width) * count);
    setPicked(Math.min(Math.max(i, 0), count - 1));
  }

  return (
    <figure className="chart">
      <figcaption aria-live="polite">
        {timeFormat.format(ratings[shown].ratedAt)}
        <strong>{ratingNames[ratings[shown].rating]}</strong>
      </figcaption>
      <div className="chart-levels" aria-hidden="true">
        {[...RATINGS].reverse().map((r) => (
          <span key={r}>{ratingNames[r]}</span>
        ))}
      </div>
      <div className="chart-plot" aria-hidden="true" onPointerDown={pick} onPointerMove={pick}>
        {RATINGS.map((r) => (
          <span key={r} className="chart-grid" style={{ top: `${y(r)}%` }} />
        ))}
        {days.slice(1).map((day) => (
          <span
            key={day.start}
            className="chart-day"
            style={{ left: `${(day.start / count) * 100}%` }}
          />
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline points={ratings.map((r, i) => `${x(i)},${y(r.rating)}`).join(' ')} />
        </svg>
        {ratings.map((r, i) => (
          <span
            key={r.ratedAt}
            className={`chart-dot level-${r.rating}`}
            data-picked={i === shown || undefined}
            style={{ left: `${x(i)}%`, top: `${y(r.rating)}%` }}
          />
        ))}
      </div>
      <div className="chart-days" aria-hidden="true">
        {days.map((day) => (
          <span key={day.start} style={{ flexGrow: day.count }}>
            {/* A narrow day has no room for its date; tapping it still shows the time. */}
            {day.count / count >= 0.2 && dayFormat.format(ratings[day.start].ratedAt)}
          </span>
        ))}
      </div>
    </figure>
  );
}
