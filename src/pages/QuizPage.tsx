import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Undo2 } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { LangTag } from '../components/LangTag';
import { PageHeader } from '../components/PageHeader';
import { Pitch } from '../components/Pitch';
import { RatingBar } from '../components/RatingBar';
import { Ring } from '../components/Ring';
import { endQuiz, finishIfDone, getQuizState, rateCard, undoRating } from '../data/quizzes';
import type { QuizState } from '../data/quizzes';
import { persons } from '../domain/conjugation';
import { countRatings } from '../domain/stats';
import { ratingNames, RATINGS, type Rating } from '../domain/types';
import { useAction } from '../lib/useAction';
import { syncNow } from '../sync/controller';
import { RoundStats } from './RoundStats';

export function QuizPage() {
  const { lang = '' } = useParams();
  const home = `/languages/${lang}`;
  // Dexie only watches every read of a function that is itself `async`.
  const state = useLiveQuery(async () => getQuizState(lang), [lang]);
  const navigate = useNavigate();
  const unfinished =
    state?.step === 'finished' && !state.round.finishedAt ? state.round.id : undefined;

  // The last cards may have been deleted instead of rated.
  useEffect(() => {
    if (unfinished) finishIfDone(unfinished).catch((e) => console.error('Could not finish', e));
  }, [unfinished]);

  if (!state) return null;
  if (state.step === 'none') return <Navigate to={home} replace />;
  if (state.step === 'waiting') {
    return (
      <main className="page">
        <PageHeader title="等待同步" back={home} />
        <p>這個測驗的部分資料還在其他裝置上，同步完成後就能繼續。</p>
        <div className="toolbar">
          <button type="button" className="btn btn-primary" onClick={() => syncNow()}>
            立即同步
          </button>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              await endQuiz(state.quiz.id);
              await navigate(home);
            }}
          >
            結束測驗
          </button>
        </div>
      </main>
    );
  }
  if (state.step === 'finished')
    return <RoundStats key={state.round.id} state={state} lang={lang} home={home} />;
  return <QuizCard state={state} home={home} />;
}

/**
 * How wide the text is, in half-width letters, so CSS can size it to fit on one line. Longer texts
 * may take two lines, but a single word is never cut.
 */
function fit(text: string): CSSProperties {
  const widthOf = (part: string) => [...part].reduce((n, c) => n + (c > '\u2e7f' ? 2 : 1), 0);
  const total = widthOf(text);
  const longest = Math.max(...text.split(/[\s\u2e80-\uffff]+/).map(widthOf));
  const width = total <= 16 ? total : Math.max(longest, total / 2);
  return { '--width': Math.max(width, 1) } as CSSProperties;
}

interface QuizCardProps {
  state: Extract<QuizState, { step: 'card' }>;
  /** the language's page, where the quiz is left to */
  home: string;
}

function QuizCard({ state, home }: QuizCardProps) {
  const { round, ratings, index, card } = state;
  const total = round.cardIds.length;
  const [revealed, setRevealed] = useState<string>();
  const { run, error } = useAction();
  const showAnswer = revealed === card.id;

  const rate = (rating: Rating) =>
    run(async () => {
      if (await rateCard(round.id, card.id, rating)) void syncNow();
    });
  const undo = () =>
    run(async () => {
      setRevealed(undefined);
      await undoRating(round.id);
    });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.repeat) return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        void undo();
      } else if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      } else if (/^[1-4]$/.test(e.key)) {
        void rate(Number(e.key) as Rating);
      } else if (e.key === ' ') {
        // Leave Space alone on the back and undo buttons, where it presses them.
        const target = e.target as HTMLElement;
        if (target.closest('a, button') && !target.closest('.ratings')) return;
        e.preventDefault();
        setRevealed(card.id);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const left = total - index - 1;
  return (
    <main className="quiz">
      <header className="quiz-head">
        <Link className="icon-btn" to={home} aria-label="離開測驗，之後可以繼續">
          <ArrowLeft aria-hidden="true" />
        </Link>
        <h1>
          <span className="visually-hidden">第 {round.number} 輪，</span>
          {index + 1} <span className="muted">/ {total}</span>
        </h1>
        <button type="button" className="text-btn" onClick={undo} disabled={ratings.size === 0}>
          <Undo2 aria-hidden="true" />
          復原
        </button>
        <RatingBar counts={countRatings(ratings.values())} total={total} />
      </header>

      <div className="stack" data-left={Math.min(left, 2)}>
        <Ring className="stack-ring" />
        <button
          key={`${card.id}-${ratings.size}`}
          type="button"
          className="flashcard"
          onClick={() => setRevealed(card.id)}
        >
          <span className="flashcard-hole" aria-hidden="true" />
          <LangTag code={card.deck.lang} />
          <span className="question">
            <span className="question-zh fit" style={fit(card.zh)}>
              {card.zh}
            </span>
            {card.pos && <span className="question-pos">{card.pos}</span>}
            {card.hint && <span className="question-hint">提示：{card.hint}</span>}
          </span>
          <span className="answer" aria-live="polite">
            {showAnswer ? (
              <span className="answer-text" lang={card.deck.lang}>
                {card.reading && (
                  <span className="answer-reading">
                    <Pitch text={card.reading} accent={card.accent} />
                  </span>
                )}
                <span className="answer-term fit" style={fit(card.term)}>
                  <Pitch text={card.term} accent={card.reading ? undefined : card.accent} />
                </span>
                {card.forms && (
                  <span className="conjugation">
                    {persons.map((person, i) => (
                      <span key={person}>
                        <small>{person}</small> <b>{card.forms?.[i] || '—'}</b>
                      </span>
                    ))}
                  </span>
                )}
              </span>
            ) : (
              <span className="answer-cover">點卡片看答案</span>
            )}
          </span>
        </button>
      </div>

      {error && <p role="alert">{error}</p>}
      <div className="ratings" role="group" aria-label="自評熟悉度">
        {RATINGS.map((r) => (
          <button key={r} type="button" className={`rating level-${r}`} onClick={() => rate(r)}>
            {ratingNames[r]}
            <kbd aria-hidden="true">{r}</kbd>
          </button>
        ))}
      </div>
    </main>
  );
}
