import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronDown, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { PageHeader } from '../components/PageHeader';
import { RatingBar } from '../components/RatingBar';
import { WeakWordsLink } from '../components/WeakWordsLink';
import { getLiveCards } from '../data/cards';
import { db, type Card } from '../data/db';
import {
  endQuiz,
  getPreviousRatings,
  startNextRound,
  undoRating,
  type QuizState,
} from '../data/quizzes';
import { getReviewLevels, setReviewLevels } from '../data/settings';
import { cardsWithRatings, compareRounds, countRatings, percent } from '../domain/stats';
import { ratingNames, RATINGS, type Rating } from '../domain/types';
import { useAction } from '../lib/useAction';
import { syncNow } from '../sync/controller';

/** 很熟 is left out: those words need no more practice. */
const REVIEWABLE: Rating[] = [1, 2, 3];

const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

interface Props {
  state: Extract<QuizState, { step: 'finished' }>;
  lang: string;
  /** the language's page, where the quiz is left to */
  home: string;
}

export function RoundStats({ state, lang, home }: Props) {
  const { quiz, round, ratings } = state;
  const navigate = useNavigate();
  const { run, busy, error } = useAction();
  const levels = useLiveQuery(getReviewLevels);
  const previous = useLiveQuery(async () => getPreviousRatings(round), [round.id]);
  const existing = useLiveQuery(async () => {
    const cards = await getLiveCards(quiz.cardIds);
    return new Set(cards.flatMap((c) => (c ? [c.id] : [])));
  }, [quiz.id]);

  const counts = countRatings(ratings.values());
  const comparison = previous && compareRounds(previous, ratings);
  const idsOf = (chosen: Rating[]) =>
    cardsWithRatings(ratings, chosen).filter((id) => existing?.has(id));
  const review = idsOf(levels ?? []);

  const undo = () => run(() => undoRating(round.id));
  const next = (cardIds: string[]) => run(() => startNextRound(round, cardIds));

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.repeat || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z')
        return;
      e.preventDefault();
      void undo();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <main className="page">
      <PageHeader title={`第 ${round.number} 輪完成`} back={home}>
        <button type="button" className="text-btn" onClick={undo} disabled={ratings.size === 0}>
          <Undo2 aria-hidden="true" />
          復原
        </button>
      </PageHeader>

      <section className="panel result">
        <p className="result-total">
          <strong>{ratings.size}</strong> 個單字
        </p>
        <RatingBar counts={counts} total={ratings.size} />
        <ul className="levels">
          {RATINGS.map((r) => (
            <Level
              key={r}
              rating={r}
              count={counts[r]}
              share={percent(counts[r], ratings.size)}
              change={comparison?.change[r]}
              cardIds={cardsWithRatings(ratings, [r])}
            />
          ))}
        </ul>
        {comparison && comparison.common > 0 && (
          <p className="comparison">
            和上一輪都有的 {comparison.common} 個單字相比：進步 {comparison.improved} 個，退步{' '}
            {comparison.declined} 個
          </p>
        )}
      </section>

      <WeakWordsLink lang={lang} />

      <section className="panel">
        <h2>複習選定的等級</h2>
        <div className="level-picks">
          {REVIEWABLE.map((r) => {
            const on = levels?.includes(r) ?? false;
            return (
              <label key={r} className={`level-pick level-${r}`}>
                <input
                  type="checkbox"
                  className="visually-hidden"
                  checked={on}
                  onChange={() =>
                    run(() =>
                      setReviewLevels(
                        REVIEWABLE.filter((x) => (x === r ? !on : levels?.includes(x))),
                      ),
                    )
                  }
                />
                <Check aria-hidden="true" />
                {ratingNames[r]} {idsOf([r]).length}
              </label>
            );
          })}
        </div>
        <button
          type="button"
          className="btn btn-primary btn-wide"
          disabled={busy || review.length === 0}
          onClick={() => next(review)}
        >
          {review.length === 0 ? '沒有可以複習的單字' : `複習 ${review.length} 個`}
        </button>
      </section>

      <div className="toolbar toolbar-even">
        <button
          type="button"
          className="btn"
          disabled={busy || !existing?.size}
          onClick={() => next(quiz.cardIds)}
        >
          全部重新開始{existing ? `（${existing.size} 個）` : ''}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await endQuiz(quiz.id);
              void syncNow();
              await navigate(home);
            })
          }
        >
          結束測驗
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </main>
  );
}

interface LevelProps {
  rating: Rating;
  count: number;
  share: number;
  change?: number;
  cardIds: string[];
}

function Level({ rating, count, share, change, cardIds }: LevelProps) {
  const [open, setOpen] = useState(false);
  return (
    <li className={`level level-${rating}`}>
      <button
        type="button"
        aria-expanded={open}
        disabled={count === 0}
        onClick={() => setOpen(!open)}
      >
        <span className="level-dot" aria-hidden="true" />
        <span className="level-name">{ratingNames[rating]}</span>
        {!!change && (
          <span className="level-change">
            <span className="visually-hidden">和上一輪相比</span>
            {signed(change)}
          </span>
        )}
        <span className="level-count">{count}</span>
        <span className="level-share">{share}%</span>
        <ChevronDown className="chevron" aria-hidden="true" />
      </button>
      {open && <LevelWords cardIds={cardIds} />}
    </li>
  );
}

/** Includes words deleted since: they were still part of this round. */
function LevelWords({ cardIds }: { cardIds: string[] }) {
  const cards = useLiveQuery(async () => {
    const found = (await db.card.bulkGet(cardIds)).filter((c): c is Card => !!c);
    const decks = await db.deck.bulkGet([...new Set(found.map((c) => c.deckId))]);
    const langs = new Map(decks.flatMap((d) => (d ? [[d.id, d.lang]] : [])));
    return found.map((card) => ({ ...card, lang: langs.get(card.deckId) }));
  }, [cardIds.join()]);
  return (
    <ul className="level-words">
      {cards?.map((card) => (
        <li key={card.id}>
          <span>{card.zh}</span>
          <span lang={card.lang}>
            {card.term}
            {card.reading && <small>（{card.reading}）</small>}
          </span>
        </li>
      ))}
    </ul>
  );
}
