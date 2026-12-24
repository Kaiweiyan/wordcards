import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useParams } from 'react-router';
import { Dialog } from '../components/Dialog';
import { PageHeader } from '../components/PageHeader';
import { StartQuizButton } from '../components/StartQuizButton';
import { WordHistory } from '../components/WordHistory';
import type { Card } from '../data/db';
import { getWeakWords } from '../data/history';
import { getQuizState, startQuizWith } from '../data/quizzes';
import { ratingNames } from '../domain/types';
import { WEAK_MIN, WEAK_RECENT } from '../domain/weak';

/** The words of a language that keep going wrong (spec: 單字歷程與常錯單字). */
export function WeakWordsPage() {
  const { lang = '' } = useParams();
  const words = useLiveQuery(async () => getWeakWords(lang), [lang]);
  const quiz = useLiveQuery(async () => getQuizState(lang), [lang]);
  const [open, setOpen] = useState<Card>();
  if (!words) return null;

  return (
    <main className="page page-home">
      <PageHeader title="常錯單字" back={`/languages/${lang}`} />
      <p className="muted">
        最近 {WEAK_RECENT} 次評分裡，有 {WEAK_MIN} 次以上是「不熟」或「模糊」的單字。
      </p>
      {words.length === 0 ? (
        <p className="empty">目前沒有常錯的單字。</p>
      ) : (
        <>
          <ul className="words">
            {words.map(({ card, weak, recent, latest }) => (
              <li key={card.id}>
                <button type="button" onClick={() => setOpen(card)}>
                  <span className="word-zh">
                    {card.zh}
                    <small>
                      {recent} 次中 {weak} 次不熟或模糊
                    </small>
                  </span>
                  <span className="word-term" lang={lang}>
                    {card.reading && <small>{card.reading}</small>}
                    {card.term}
                  </span>
                  <span className={`word-level level-${latest}`}>{ratingNames[latest]}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="dock">
            <p>{words.length} 個單字</p>
            <StartQuizButton
              lang={lang}
              label="測驗這些單字"
              quiz={quiz}
              disabled={false}
              onStart={() =>
                startQuizWith(
                  lang,
                  words.map((w) => w.card.id),
                )
              }
            />
          </div>
        </>
      )}
      {open && (
        <Dialog title={open.zh} onClose={() => setOpen(undefined)}>
          <p className="history-term" lang={lang}>
            {open.reading && <small>{open.reading}</small>}
            {open.term}
          </p>
          <WordHistory cardId={open.id} />
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => setOpen(undefined)}>
              關閉
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
